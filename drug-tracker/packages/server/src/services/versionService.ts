import { prisma } from '../config/database.js'
import { env } from '../config/env.js'

interface VersionInfo {
  minVersion: string
  latestVersion: string
  downloadUrl: string
}

export async function getVersionInfo(): Promise<VersionInfo> {
  const rows = await prisma.systemStatus.findMany({
    where: {
      key: { in: ['min_version', 'latest_version', 'download_url'] },
    },
  })

  const dbMap = new Map(rows.map((r) => [r.key, r.value]))

  return {
    minVersion: dbMap.get('min_version') || env.MIN_VERSION,
    latestVersion: dbMap.get('latest_version') || env.LATEST_VERSION,
    downloadUrl: dbMap.get('download_url') || env.DOWNLOAD_URL,
  }
}
