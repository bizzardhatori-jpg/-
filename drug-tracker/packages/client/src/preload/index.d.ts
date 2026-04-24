import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI & {
      tokenStorage: {
        save: (data: string) => Promise<void>
        load: () => Promise<string | null>
        clear: () => Promise<void>
      }
      historyDb: {
        saveRound: (data: {
          roomId: string
          timestamp: string
          gridData: string
          targetNames: string
          drugNames: string
        }) => Promise<{ id: number }>
        getList: (page: number, pageSize: number) => Promise<{
          rows: Array<{ id: number; roomId: string; timestamp: string; targetNames: string }>
          total: number
        }>
        getDetail: (id: number) => Promise<{
          id: number
          roomId: string
          timestamp: string
          gridData: string
          targetNames: string
          drugNames: string
        } | null>
      }
      appVersion: () => Promise<string>
    }
    log: {
      info: (...params: unknown[]) => void
      warn: (...params: unknown[]) => void
      error: (...params: unknown[]) => void
      debug: (...params: unknown[]) => void
      verbose: (...params: unknown[]) => void
    }
  }
}
