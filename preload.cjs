// The only bridge between the interface and Node: a fixed list of calls, no Node API exposed.
const { contextBridge, ipcRenderer, webFrame } = require('electron');

contextBridge.exposeInMainWorld('app', {
  auth: () => ipcRenderer.invoke('auth:state'),
  signIn: () => ipcRenderer.invoke('auth:signin'),
  signOut: () => ipcRenderer.invoke('auth:signout'),
  refreshDeveloperToken: () => ipcRenderer.invoke('auth:refresh-token'),
  userFiles: () => ipcRenderer.invoke('user:get'),
  onUserFilesChanged: (cb) => ipcRenderer.on('user:changed', () => cb()),
  cacheGet: (key) => ipcRenderer.invoke('cache:get', key),
  cacheSet: (key, value) => ipcRenderer.invoke('cache:set', key, value),
  setZoom: (factor) => webFrame.setZoomFactor(factor),
  switchAccount: () => ipcRenderer.invoke('auth:switch'),
  userRead: (name) => ipcRenderer.invoke('user:read', name),
  userWrite: (name, data) => ipcRenderer.invoke('user:write', name, data),
  userDelete: (name) => ipcRenderer.invoke('user:delete', name),
  userList: () => ipcRenderer.invoke('user:list'),
  pickColor: () => ipcRenderer.invoke('color:pick'),
  advanced: {
    diagnostics: () => ipcRenderer.invoke('advanced:diagnostics'),
    clearCache: (what) => ipcRenderer.invoke('advanced:clear-cache', what),
    reinstallWidevine: () => ipcRenderer.invoke('advanced:reinstall-widevine'),
    devtools: () => ipcRenderer.invoke('advanced:devtools'),
    resetUserFiles: () => ipcRenderer.invoke('advanced:reset-user'),
  },
});
