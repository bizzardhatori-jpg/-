import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'

dayjs.extend(utc)
dayjs.extend(timezone)

const BIZ_TZ = 'Asia/Shanghai'

/** 今日 00:00（北京时间），返回 UTC Date 用于 Prisma/Redis */
export function startOfTodayCST(): Date {
  return dayjs().tz(BIZ_TZ).startOf('day').toDate()
}

/** 本周一 00:00（北京时间） */
export function startOfWeekCST(): Date {
  return dayjs().tz(BIZ_TZ).startOf('week').add(1, 'day').toDate()
}

/** 今日日期字符串 YYYY-MM-DD（北京时间），用于 Redis DAU key */
export function todayStrCST(): string {
  return dayjs().tz(BIZ_TZ).format('YYYY-MM-DD')
}
