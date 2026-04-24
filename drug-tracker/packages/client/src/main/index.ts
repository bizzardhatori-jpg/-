import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import log from 'electron-log/main'
import { initDatabase } from './database'

// 初始化 electron-log
log.initialize()

// 配置日志按天生成本地 .log 文件 (FR-309)
log.transports.file.maxSize = 10 * 1024 * 1024 // 10MB
log.transports.file.format = '[{y}-{m}-{d} {h}:{i}:{s}.{ms}] [{level}] {text}'

log.info('应用启动中...')

// === Token 持久化 IPC handlers ===
const TOKEN_FILE = join(app.getPath('userData'), 'auth-token.json')
const BOUNDS_FILE = join(app.getPath('userData'), 'window-bounds.json')

ipcMain.handle('token:save', (_event, data: string) => {
  writeFileSync(TOKEN_FILE, data, 'utf-8')
})

ipcMain.handle('token:load', () => {
  if (!existsSync(TOKEN_FILE)) return null
  return readFileSync(TOKEN_FILE, 'utf-8')
})

ipcMain.handle('token:clear', () => {
  if (existsSync(TOKEN_FILE)) unlinkSync(TOKEN_FILE)
})

// === 应用版本 IPC handler (FR-601) ===
ipcMain.handle('app:getVersion', () => app.getVersion())

// === 窗口防抢焦点 IPC handler ===
// 开启后窗口点击不会激活/置顶（WS_EX_NOACTIVATE）
ipcMain.handle('window:set-no-activate', (_event, enabled: boolean) => {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win || win.isDestroyed()) return
  win.setFocusable(!enabled)
  log.info(`[NO_ACTIVATE] ${enabled ? '开启' : '关闭'}防抢焦点`)
})

function loadWindowBounds(): Partial<Electron.Rectangle> {
  try {
    if (existsSync(BOUNDS_FILE)) {
      return JSON.parse(readFileSync(BOUNDS_FILE, 'utf-8'))
    }
  } catch {
    // 文件损坏时忽略，使用默认值
  }
  return {}
}

function createWindow(): void {
  const savedBounds = loadWindowBounds()
  const mainWindow = new BrowserWindow({
    width: savedBounds.width || 1280,
    height: savedBounds.height || 720,
    x: savedBounds.x,
    y: savedBounds.y,
    minWidth: 400, // UX-DR2：极限紧凑模式最小宽度
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      devTools: is.dev
    }
  })

  // 防抖保存窗口位置/尺寸（原生 setTimeout，禁止 lodash）
  let saveTimeout: NodeJS.Timeout | null = null
  const saveBounds = () => {
    if (saveTimeout) clearTimeout(saveTimeout)
    saveTimeout = setTimeout(() => {
      if (!mainWindow.isDestroyed()) {
        try {
          writeFileSync(BOUNDS_FILE, JSON.stringify(mainWindow.getBounds()), 'utf-8')
        } catch {
          // 写入失败时静默忽略
        }
      }
    }, 500)
  }
  mainWindow.on('resize', saveBounds)
  mainWindow.on('move', saveBounds)

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    log.info('主窗口已显示')
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR 支持：开发模式加载 dev server URL，生产模式加载本地文件
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // 生产环境拦截 DevTools 快捷键（F12、Ctrl+Shift+I）
  if (!is.dev) {
    mainWindow.webContents.on('before-input-event', (_event, input) => {
      if (
        input.key === 'F12' ||
        (input.control && input.shift && input.key.toLowerCase() === 'i')
      ) {
        _event.preventDefault()
      }
    })
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.drug-tracker.client')

  // Story 6.2: 初始化本地 SQLite 历史数据库
  initDatabase()

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    log.info('所有窗口已关闭，退出应用')
    app.quit()
  }
})
