import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import log from 'electron-log/preload'

// 暴露 Electron API 到渲染进程
contextBridge.exposeInMainWorld('electron', {
  ...electronAPI,
  tokenStorage: {
    save: (data: string) => ipcRenderer.invoke('token:save', data),
    load: () => ipcRenderer.invoke('token:load'),
    clear: () => ipcRenderer.invoke('token:clear')
  },
  historyDb: {
    saveRound: (data: {
      roomId: string
      timestamp: string
      gridData: string
      targetNames: string
      drugNames: string
    }) => ipcRenderer.invoke('history:save-round', data),
    getList: (page: number, pageSize: number) =>
      ipcRenderer.invoke('history:get-list', page, pageSize),
    getDetail: (id: number) =>
      ipcRenderer.invoke('history:get-detail', id),
  },
  appVersion: () => ipcRenderer.invoke('app:getVersion'),
  setNoActivate: (enabled: boolean) => ipcRenderer.invoke('window:set-no-activate', enabled),
})

// 暴露日志 API 到渲染进程 (FR-309)
contextBridge.exposeInMainWorld('log', log.functions)
