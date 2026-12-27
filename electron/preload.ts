import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { RemoteCommand, RemoteNetworkUrl, RemoteStatus } from './remoteServer';
import type { DshowDeviceInfo, DshowSessionStatus, DshowSourceConfig } from './dshowManager';
import type {
  MediamtxPathStatus,
  MediamtxStatus,
  StreamNetworkEndpoint,
  StreamSourceConfig,
} from './mediamtxManager';
import type { UpdatePhase, UpdateStatus } from './updaterManager';

export type { RemoteCommand, RemoteNetworkUrl, RemoteStatus };
export type { DshowDeviceInfo, DshowSessionStatus, DshowSourceConfig };
export type { MediamtxPathStatus, MediamtxStatus, StreamNetworkEndpoint, StreamSourceConfig };
export type { UpdatePhase, UpdateStatus };

export interface DisplayInfo {
  id: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  workArea: { x: number; y: number; width: number; height: number };
  scaleFactor: number;
  isPrimary: boolean;
}

export interface OutputStatus {
  open: boolean;
  displayId: number | null;
}

export interface DesktopSourceInfo {
  id: string;
  name: string;
  thumbnailDataUrl: string;
  appIconDataUrl: string | null;
  kind: 'screen' | 'window';
}

export interface PickedMediaFile {
  path: string;
  name: string;
  kind: 'video' | 'image';
}

const api = {
  getDisplays: (): Promise<DisplayInfo[]> => ipcRenderer.invoke('displays:get'),

  onDisplaysChanged: (cb: (displays: DisplayInfo[]) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, displays: DisplayInfo[]) => cb(displays);
    ipcRenderer.on('displays:changed', handler);
    return () => ipcRenderer.removeListener('displays:changed', handler);
  },

  openOutput: (displayId?: number): Promise<OutputStatus> =>
    ipcRenderer.invoke('output:open', displayId),

  closeOutput: (): Promise<void> => ipcRenderer.invoke('output:close'),

  setOutputDisplay: (displayId: number): Promise<void> =>
    ipcRenderer.invoke('output:set-display', displayId),

  getOutputStatus: (): Promise<OutputStatus> => ipcRenderer.invoke('output:status'),

  onOutputStatusChanged: (cb: (status: OutputStatus) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: OutputStatus) => cb(status);
    ipcRenderer.on('output:status-changed', handler);
    return () => ipcRenderer.removeListener('output:status-changed', handler);
  },

  syncStateToOutput: (state: unknown): void => {
    ipcRenderer.send('state:sync', state);
  },

  onStudioState: (cb: (state: unknown) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: unknown) => cb(state);
    ipcRenderer.on('state:update', handler);
    return () => ipcRenderer.removeListener('state:update', handler);
  },

  notifyOutputReady: (): void => {
    ipcRenderer.send('output:ready');
  },

  onOutputReady: (cb: () => void): (() => void) => {
    const handler = () => cb();
    ipcRenderer.on('output:ready', handler);
    return () => ipcRenderer.removeListener('output:ready', handler);
  },

  listDesktopSources: (): Promise<DesktopSourceInfo[]> =>
    ipcRenderer.invoke('sources:list-desktop'),

  pickMediaFiles: (): Promise<PickedMediaFile[]> =>
    ipcRenderer.invoke('dialog:pick-media'),

  pickImageFile: (): Promise<string | null> =>
    ipcRenderer.invoke('dialog:pick-image'),

  loadPersistedState: (): Promise<unknown | null> => ipcRenderer.invoke('store:load'),

  savePersistedState: (state: unknown): Promise<void> => ipcRenderer.invoke('store:save', state),

  getBrowserStreamId: (
    sourceId: string,
    url: string,
    zoomFactor?: number
  ): Promise<string> => ipcRenderer.invoke('browser:get-stream-id', sourceId, url, zoomFactor),

  openBrowserInteract: (sourceId: string, url: string, title?: string): Promise<void> =>
    ipcRenderer.invoke('browser:interact', sourceId, url, title),

  navigateBrowserSource: (sourceId: string, url: string): Promise<void> =>
    ipcRenderer.invoke('browser:navigate', sourceId, url),

  reloadBrowserSource: (sourceId: string): Promise<void> =>
    ipcRenderer.invoke('browser:reload', sourceId),

  goBackBrowserSource: (sourceId: string): Promise<void> =>
    ipcRenderer.invoke('browser:back', sourceId),

  goForwardBrowserSource: (sourceId: string): Promise<void> =>
    ipcRenderer.invoke('browser:forward', sourceId),

  setBrowserZoom: (sourceId: string, zoomFactor: number): Promise<void> =>
    ipcRenderer.invoke('browser:set-zoom', sourceId, zoomFactor),

  destroyBrowserSource: (sourceId: string): Promise<void> =>
    ipcRenderer.invoke('browser:destroy', sourceId),

  getPathForFile: (file: File): string => webUtils.getPathForFile(file),

  getRemoteStatus: (): Promise<RemoteStatus> => ipcRenderer.invoke('remote:status'),

  startRemoteServer: (port?: number): Promise<RemoteStatus> =>
    ipcRenderer.invoke('remote:start', port),

  stopRemoteServer: (): Promise<RemoteStatus> => ipcRenderer.invoke('remote:stop'),

  regenerateRemotePin: (): Promise<RemoteStatus> =>
    ipcRenderer.invoke('remote:regenerate-pin'),

  setRemoteRequirePin: (requirePin: boolean): Promise<RemoteStatus> =>
    ipcRenderer.invoke('remote:set-require-pin', requirePin),

  onRemoteStatusChanged: (cb: (status: RemoteStatus) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: RemoteStatus) => cb(status);
    ipcRenderer.on('remote:status-changed', handler);
    return () => ipcRenderer.removeListener('remote:status-changed', handler);
  },

  onRemoteCommand: (cb: (cmd: RemoteCommand) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, cmd: RemoteCommand) => cb(cmd);
    ipcRenderer.on('remote:command', handler);
    return () => ipcRenderer.removeListener('remote:command', handler);
  },

  listDshowDevices: (): Promise<DshowDeviceInfo[]> =>
    ipcRenderer.invoke('dshow:list-devices'),

  ensureDshowStream: (
    sourceId: string,
    config: DshowSourceConfig
  ): Promise<{ streamUrl: string; configKey: string }> =>
    ipcRenderer.invoke('dshow:ensure-stream', sourceId, config),

  stopDshowStream: (sourceId: string): Promise<void> =>
    ipcRenderer.invoke('dshow:stop-stream', sourceId),

  getDshowStatus: (sourceId: string): Promise<DshowSessionStatus> =>
    ipcRenderer.invoke('dshow:status', sourceId),

  openDshowDialog: (
    sourceId: string,
    deviceName: string,
    dialogType: 'crossbar' | 'video'
  ): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('dshow:open-dialog', sourceId, deviceName, dialogType),

  ensureMediamtx: (streamPath?: string): Promise<MediamtxStatus> =>
    ipcRenderer.invoke('mediamtx:ensure', streamPath),

  getMediamtxStatus: (streamPath?: string): Promise<MediamtxStatus> =>
    ipcRenderer.invoke('mediamtx:status', streamPath),

  getMediamtxPathStatus: (streamPath: string): Promise<MediamtxPathStatus> =>
    ipcRenderer.invoke('mediamtx:path-status', streamPath),

  getUpdateStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke('updater:status'),

  checkForUpdates: (): Promise<UpdateStatus> => ipcRenderer.invoke('updater:check'),

  downloadUpdate: (): Promise<UpdateStatus> => ipcRenderer.invoke('updater:download'),

  cancelUpdateDownload: (): Promise<UpdateStatus> => ipcRenderer.invoke('updater:cancel'),

  installDownloadedUpdate: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('updater:install'),

  openReleasesPage: (): Promise<void> => ipcRenderer.invoke('updater:open-releases'),

  onUpdateStatusChanged: (cb: (status: UpdateStatus) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: UpdateStatus) => cb(status);
    ipcRenderer.on('updater:status-changed', handler);
    return () => ipcRenderer.removeListener('updater:status-changed', handler);
  },
};

contextBridge.exposeInMainWorld('ledApi', api);
