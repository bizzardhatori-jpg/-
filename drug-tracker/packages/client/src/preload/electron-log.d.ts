declare module 'electron-log/main' {
  import log from 'electron-log'
  export default log
}

declare module 'electron-log/preload' {
  const preload: {
    functions: {
      info: (...params: unknown[]) => void
      warn: (...params: unknown[]) => void
      error: (...params: unknown[]) => void
      debug: (...params: unknown[]) => void
      verbose: (...params: unknown[]) => void
    }
  }
  export default preload
}
