//#region \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
		key = keys[i];
		if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: ((k) => from[k]).bind(null, key),
			enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
		});
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
//#endregion
let electron = require("electron");
let path = require("path");
let fs = require("fs");
let _electron_toolkit_utils = require("@electron-toolkit/utils");
let electron_log_main = require("electron-log/main");
electron_log_main = __toESM(electron_log_main);
let better_sqlite3 = require("better-sqlite3");
better_sqlite3 = __toESM(better_sqlite3);
//#region src/main/database.ts
var db;
function initDatabase() {
	const dbPath = (0, path.join)(electron.app.getPath("userData"), "round-history.db");
	db = new better_sqlite3.default(dbPath);
	db.pragma("journal_mode = WAL");
	db.exec(`
    CREATE TABLE IF NOT EXISTS round_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roomId TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      gridData TEXT NOT NULL,
      targetNames TEXT NOT NULL,
      drugNames TEXT NOT NULL
    )
  `);
	db.exec(`
    CREATE INDEX IF NOT EXISTS idx_round_history_timestamp
    ON round_history (timestamp DESC)
  `);
	electron_log_main.default.info("[database] SQLite 初始化完成:", dbPath);
	electron.ipcMain.handle("history:save-round", (_event, data) => {
		const result = db.prepare("INSERT INTO round_history (roomId, timestamp, gridData, targetNames, drugNames) VALUES (?, ?, ?, ?, ?)").run(data.roomId, data.timestamp, data.gridData, data.targetNames, data.drugNames);
		electron_log_main.default.info("[database] 归档成功, id:", result.lastInsertRowid);
		return { id: result.lastInsertRowid };
	});
	electron.ipcMain.handle("history:get-list", (_event, page, pageSize) => {
		const offset = (page - 1) * pageSize;
		return {
			rows: db.prepare("SELECT id, roomId, timestamp, targetNames FROM round_history ORDER BY timestamp DESC LIMIT ? OFFSET ?").all(pageSize, offset),
			total: db.prepare("SELECT COUNT(*) as count FROM round_history").get().count
		};
	});
	electron.ipcMain.handle("history:get-detail", (_event, id) => {
		return db.prepare("SELECT * FROM round_history WHERE id = ?").get(id) ?? null;
	});
}
//#endregion
//#region src/main/index.ts
electron_log_main.default.initialize();
electron_log_main.default.transports.file.maxSize = 10 * 1024 * 1024;
electron_log_main.default.transports.file.format = "[{y}-{m}-{d} {h}:{i}:{s}.{ms}] [{level}] {text}";
electron_log_main.default.info("应用启动中...");
var TOKEN_FILE = (0, path.join)(electron.app.getPath("userData"), "auth-token.json");
var BOUNDS_FILE = (0, path.join)(electron.app.getPath("userData"), "window-bounds.json");
electron.ipcMain.handle("token:save", (_event, data) => {
	(0, fs.writeFileSync)(TOKEN_FILE, data, "utf-8");
});
electron.ipcMain.handle("token:load", () => {
	if (!(0, fs.existsSync)(TOKEN_FILE)) return null;
	return (0, fs.readFileSync)(TOKEN_FILE, "utf-8");
});
electron.ipcMain.handle("token:clear", () => {
	if ((0, fs.existsSync)(TOKEN_FILE)) (0, fs.unlinkSync)(TOKEN_FILE);
});
electron.ipcMain.handle("app:getVersion", () => electron.app.getVersion());
electron.ipcMain.handle("window:set-no-activate", (_event, enabled) => {
	const win = electron.BrowserWindow.getAllWindows()[0];
	if (!win || win.isDestroyed()) return;
	win.setFocusable(!enabled);
	electron_log_main.default.info(`[NO_ACTIVATE] ${enabled ? "开启" : "关闭"}防抢焦点`);
});
function loadWindowBounds() {
	try {
		if ((0, fs.existsSync)(BOUNDS_FILE)) return JSON.parse((0, fs.readFileSync)(BOUNDS_FILE, "utf-8"));
	} catch {}
	return {};
}
function createWindow() {
	const savedBounds = loadWindowBounds();
	const mainWindow = new electron.BrowserWindow({
		width: savedBounds.width || 1280,
		height: savedBounds.height || 720,
		x: savedBounds.x,
		y: savedBounds.y,
		minWidth: 400,
		show: false,
		autoHideMenuBar: true,
		webPreferences: {
			preload: (0, path.join)(__dirname, "../preload/index.js"),
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: false,
			devTools: _electron_toolkit_utils.is.dev
		}
	});
	let saveTimeout = null;
	const saveBounds = () => {
		if (saveTimeout) clearTimeout(saveTimeout);
		saveTimeout = setTimeout(() => {
			if (!mainWindow.isDestroyed()) try {
				(0, fs.writeFileSync)(BOUNDS_FILE, JSON.stringify(mainWindow.getBounds()), "utf-8");
			} catch {}
		}, 500);
	};
	mainWindow.on("resize", saveBounds);
	mainWindow.on("move", saveBounds);
	mainWindow.on("ready-to-show", () => {
		mainWindow.show();
		electron_log_main.default.info("主窗口已显示");
	});
	mainWindow.webContents.setWindowOpenHandler((details) => {
		electron.shell.openExternal(details.url);
		return { action: "deny" };
	});
	if (_electron_toolkit_utils.is.dev && process.env["ELECTRON_RENDERER_URL"]) mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
	else mainWindow.loadFile((0, path.join)(__dirname, "../renderer/index.html"));
	if (!_electron_toolkit_utils.is.dev) mainWindow.webContents.on("before-input-event", (_event, input) => {
		if (input.key === "F12" || input.control && input.shift && input.key.toLowerCase() === "i") _event.preventDefault();
	});
}
electron.app.whenReady().then(() => {
	_electron_toolkit_utils.electronApp.setAppUserModelId("com.drug-tracker.client");
	initDatabase();
	electron.app.on("browser-window-created", (_, window) => {
		_electron_toolkit_utils.optimizer.watchWindowShortcuts(window);
	});
	createWindow();
	electron.app.on("activate", () => {
		if (electron.BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});
electron.app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		electron_log_main.default.info("所有窗口已关闭，退出应用");
		electron.app.quit();
	}
});
//#endregion
