import { randomInt } from 'node:crypto'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, MAX_ROOM_MEMBERS, ROOM_TTL_SECONDS, ROOM_ID_MIN_LENGTH, ROOM_ID_MAX_LENGTH, ROOM_PASSWORD_MIN_LENGTH, ROOM_PASSWORD_MAX_LENGTH } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

const MAX_JOIN_RETRIES = 3
const GENERATE_ROOM_ID_MAX_RETRIES = 10

interface RoomMemberEntry {
  userId: number
  username: string
  isHost: boolean
}

// 补丁 3：自定义错误类，携带已存在的 roomId
export class RoomExistsError extends AppError {
  public readonly roomId: string
  constructor(roomId: string) {
    super(409, ErrorCode.ROOM_EXISTS, '您已有一个进行中的房间')
    this.roomId = roomId
  }
}

// 补丁 4：使用 crypto.randomInt（密码学安全随机数），禁止 Math.random
async function generateRoomId(): Promise<string> {
  for (let len = ROOM_ID_MIN_LENGTH; len <= ROOM_ID_MAX_LENGTH; len++) {
    const min = Math.pow(10, len - 1)
    const max = Math.pow(10, len)
    for (let attempt = 0; attempt < GENERATE_ROOM_ID_MAX_RETRIES; attempt++) {
      const id = String(randomInt(min, max))
      const exists = await redisClient.exists(`room:${id}:meta`)
      if (!exists) return id
    }
  }
  throw new AppError(500, ErrorCode.INTERNAL_ERROR, '房号生成失败，请稍后重试')
}

// 补丁 2：O(1) 反向映射查找，彻底消灭 SCAN
export async function findUserActiveRoom(userId: number): Promise<string | null> {
  const roomId = await redisClient.get(`user:${userId}:activeRoom`)
  if (!roomId) return null

  // 防御性检查：反向映射 key 存在，但 meta 可能已被 TTL 清理（孤儿 key）
  const stillExists = await redisClient.exists(`room:${roomId}:meta`)
  if (stillExists) return roomId

  // 清理孤儿反向映射 key
  await redisClient.del(`user:${userId}:activeRoom`)
  return null
}

export async function createRoom(
  userId: number,
  username: string,
  password: string,
): Promise<{ roomId: string; password: string }> {
  // 1. 密码格式校验
  const passwordRegex = new RegExp(
    `^\\d{${ROOM_PASSWORD_MIN_LENGTH},${ROOM_PASSWORD_MAX_LENGTH}}$`
  )
  if (!passwordRegex.test(password)) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR,
      `房间密码须为 ${ROOM_PASSWORD_MIN_LENGTH}-${ROOM_PASSWORD_MAX_LENGTH} 位数字`)
  }

  // 2. 补丁 2：O(1) 反向映射检查（禁止 SCAN）
  const existingRoomId = await findUserActiveRoom(userId)
  if (existingRoomId) {
    // 补丁 3：抛出携带 roomId 的错误，路由层返回给客户端
    throw new RoomExistsError(existingRoomId)
  }

  // 3. 生成唯一房号（补丁 4：使用 crypto.randomInt）
  const roomId = await generateRoomId()

  // 4. 构建房间元数据
  const members: RoomMemberEntry[] = [{ userId, username, isHost: true }]
  const now = new Date().toISOString()

  // 5. 写入 Redis Hash
  await redisClient.hset(`room:${roomId}:meta`, {
    hostId: String(userId),
    hostUsername: username,
    password: password,
    status: 'active',
    createdAt: now,
    members: JSON.stringify(members),
  })
  await redisClient.expire(`room:${roomId}:meta`, ROOM_TTL_SECONDS)

  // 6. 补丁 2：写入反向映射 key（TTL 与 room:meta 保持一致）
  await redisClient.set(`user:${userId}:activeRoom`, roomId, 'EX', ROOM_TTL_SECONDS)

  logger.info('Room created', { roomId, hostId: userId, hostUsername: username })

  return { roomId, password }
}

export async function joinRoom(
  userId: number,
  username: string,
  roomId: string,
  password: string,
): Promise<{ roomId: string; hostUsername: string; members: RoomMemberEntry[] }> {
  // AC-2: 检查用户是否已在其他活跃房间
  const activeRoom = await redisClient.get(`user:${userId}:activeRoom`)
  if (activeRoom && activeRoom !== roomId) {
    throw new RoomExistsError(activeRoom)
  }

  // 乐观锁重试循环（补丁 1）
  for (let attempt = 0; attempt < MAX_JOIN_RETRIES; attempt++) {
    const metaKey = `room:${roomId}:meta`
    const gridKey = `room:${roomId}:grid`

    // WATCH meta key
    await redisClient.watch(metaKey)

    try {
      // 获取房间元数据
      const meta = await redisClient.hgetall(metaKey)

      // AC-1: 校验房间是否存在且为 active
      if (!meta || !meta.status || meta.status !== 'active') {
        await redisClient.unwatch()
        throw new AppError(404, ErrorCode.ROOM_NOT_FOUND, '房间不存在或已关闭')
      }

      // AC-1: 校验密码
      if (meta.password !== password) {
        await redisClient.unwatch()
        throw new AppError(401, ErrorCode.ROOM_PASSWORD_INVALID, '房间密码错误')
      }

      // Story 3-6 AC-5: 黑名单拦截 — 被踢用户本局禁止重入
      const bannedUsers: number[] = JSON.parse(meta.bannedUsers || '[]')
      if (bannedUsers.includes(userId)) {
        await redisClient.unwatch()
        throw new AppError(403, ErrorCode.BANNED_FROM_ROOM, '您已被移出该房间，本局无法再次加入')
      }

      const members: RoomMemberEntry[] = JSON.parse(meta.members || '[]')

      // AC-2: 幂等 — 用户已在此房间中
      if (members.some((m) => m.userId === userId)) {
        await redisClient.unwatch()
        return { roomId, hostUsername: meta.hostUsername || '', members }
      }

      // AC-1: 校验房间人数
      if (members.length >= MAX_ROOM_MEMBERS) {
        await redisClient.unwatch()
        throw new AppError(403, ErrorCode.ROOM_FULL, '当前房间已满 8 人，无法加入')
      }

      // 加入成员
      members.push({ userId, username, isHost: false })

      // MULTI/EXEC 提交事务（补丁 1）
      const multi = redisClient.multi()
      multi.hset(metaKey, 'members', JSON.stringify(members))
      // AC-3: 刷新 meta TTL
      multi.expire(metaKey, ROOM_TTL_SECONDS)

      const results = await multi.exec()

      if (!results) {
        // WATCH 检测到并发修改，重试
        logger.warn('joinRoom: concurrent modification detected, retrying', {
          userId,
          roomId,
          attempt: attempt + 1,
        })
        continue
      }

      // AC-3: 盲刷新 grid TTL（补丁 3）
      await redisClient.expire(gridKey, ROOM_TTL_SECONDS)

      // AC-3: 设置 user activeRoom 映射
      await redisClient.set(`user:${userId}:activeRoom`, roomId, 'EX', ROOM_TTL_SECONDS)

      logger.info('User joined room', { userId, username, roomId, memberCount: members.length })

      return { roomId, hostUsername: meta.hostUsername || '', members }
    } catch (err) {
      // 确保释放 WATCH（补丁 1 finally）
      await redisClient.unwatch()
      throw err
    }
  }

  // 重试耗尽
  throw new AppError(500, ErrorCode.INTERNAL_ERROR, '服务器繁忙，请重试')
}
