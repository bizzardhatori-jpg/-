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
let _electron_toolkit_preload = require("@electron-toolkit/preload");
let electron_log_preload = require("electron-log/preload");
electron_log_preload = __toESM(electron_log_preload);
//#region src/preload/index.ts
electron.contextBridge.exposeInMainWorld("electron", {
	..._electron_toolkit_preload.electronAPI,
	tokenStorage: {
		save: (data) => electron.ipcRenderer.invoke("token:save", data),
		load: () => electron.ipcRenderer.invoke("token:load"),
		clear: () => electron.ipcRenderer.invoke("token:clear")
	},
	historyDb: {
		saveRound: (data) => electron.ipcRenderer.invoke("history:save-round", data),
		getList: (page, pageSize) => electron.ipcRenderer.invoke("history:get-list", page, pageSize),
		getDetail: (id) => electron.ipcRenderer.invoke("history:get-detail", id)
	},
	appVersion: () => electron.ipcRenderer.invoke("app:getVersion"),
	setNoActivate: (enabled) => electron.ipcRenderer.invoke("window:set-no-activate", enabled)
});
electron.contextBridge.exposeInMainWorld("log", electron_log_preload.default.functions);
//#endregion
