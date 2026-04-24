import * as svgCaptcha from 'svg-captcha'
import crypto from 'node:crypto'
import { redisClient } from '../config/redis.js'
import { CAPTCHA_TTL_SECONDS } from '@drug-tracker/shared'

export async function generateCaptcha(): Promise<{ captchaId: string; svg: string }> {
  const captcha = svgCaptcha.create({
    size: 4,
    noise: 2,
    color: true,
    background: '#0d1117',
  })

  const captchaId = crypto.randomUUID()
  await redisClient.set(`captcha:${captchaId}`, captcha.text.toLowerCase(), 'EX', CAPTCHA_TTL_SECONDS)

  return { captchaId, svg: captcha.data }
}

export async function verifyCaptcha(captchaId: string, answer: string): Promise<boolean> {
  const stored = await redisClient.get(`captcha:${captchaId}`)
  if (!stored) {
    return false
  }

  if (stored === answer.toLowerCase()) {
    await redisClient.del(`captcha:${captchaId}`)
    return true
  }

  return false
}
