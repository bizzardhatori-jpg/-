/** 校验房间号：4-6位纯数字 */
export function isValidRoomId(id: string): boolean {
  return /^\d{4,6}$/.test(id)
}

/** 校验房间密码：4-8位纯数字 */
export function isValidRoomPassword(password: string): boolean {
  return /^\d{4,8}$/.test(password)
}
