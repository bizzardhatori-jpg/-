import Database from 'better-sqlite3'
import { app, ipcMain } from 'electron'
import { join } from 'path'
import log from 'electron-log/main'

let db: Database.Database

export function initDatabase(): void {
  const dbPath = join(app.getPath('userData'), 'round-history.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')

  db.exec(`
    CREATE TABLE IF NOT EXISTS round_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roomId TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      gridData TEXT NOT NULL,
      targetNames TEXT NOT NULL,
      drugNames TEXT NOT NULL
    )
  `)

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_round_history_timestamp
    ON round_history (timestamp DESC)
  `)

  log.info('[database] SQLite 初始化完成:', dbPath)

  // 注册 IPC handlers
  ipcMain.handle('history:save-round', (_event, data: {
    roomId: string
    timestamp: string
    gridData: string
    targetNames: string
    drugNames: string
  }) => {
    const stmt = db.prepare(
      'INSERT INTO round_history (roomId, timestamp, gridData, targetNames, drugNames) VALUES (?, ?, ?, ?, ?)'
    )
    const result = stmt.run(data.roomId, data.timestamp, data.gridData, data.targetNames, data.drugNames)
    log.info('[database] 归档成功, id:', result.lastInsertRowid)
    return { id: result.lastInsertRowid }
  })

  ipcMain.handle('history:get-list', (_event, page: number, pageSize: number) => {
    const offset = (page - 1) * pageSize
    const rows = db.prepare(
      'SELECT id, roomId, timestamp, targetNames FROM round_history ORDER BY timestamp DESC LIMIT ? OFFSET ?'
    ).all(pageSize, offset)

    const total = (db.prepare('SELECT COUNT(*) as count FROM round_history').get() as { count: number }).count
    return { rows, total }
  })

  ipcMain.handle('history:get-detail', (_event, id: number) => {
    return db.prepare('SELECT * FROM round_history WHERE id = ?').get(id) ?? null
  })
}
