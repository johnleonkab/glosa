// The page's only door to the main process (see src/platform/electron/bridge.ts).
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('glosaDesktop', {
  session: () => ipcRenderer.invoke('glosa:session'),
  token: () => ipcRenderer.invoke('glosa:token'),
  signIn: (texts: unknown) => ipcRenderer.invoke('glosa:signIn', texts),
  signOut: () => ipcRenderer.invoke('glosa:signOut'),
  config: () => ipcRenderer.invoke('glosa:config'),
});
