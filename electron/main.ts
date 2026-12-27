import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  net,
  protocol,
  screen,
  session,
} from 'electron';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { loadState, saveState } from './store';
import {
  destroyAllDshowStreams,
  ensureDshowStream,
  getDshowStatus,
  listDshowDevices,
  openDshowDialog,
  stopDshowStream,
  type DshowSourceConfig,
} from './dshowManager';
import {
  destroyMediamtx,
  ensureMediamtxRunning,
  getMediamtxPathStatus,
  getMediamtxStatus,
} from './mediamtxManager';
import {
  cancelUpdateDownload,
  checkForUpdates,
  configureUpdater,
  downloadUpdate,
  getUpdateStatus,
  installDownloadedUpdate,
  openReleasesPage,
} from './updaterManager';
import {
  destroyAllBrowserSources,
  destroyBrowserSource,
  getBrowserMediaSourceId,
  goBackBrowserSource,
  goForwardBrowserSource,
  navigateBrowserSource,
  openBrowserInteract,
  reloadBrowserSource,
  setBrowserZoom,
  syncBrowserAudio,
} from './browserManager';
import type { DesktopSourceInfo, DisplayInfo, OutputStatus, PickedMediaFile } from './preload';
import {
  broadcastRemoteState,
  configureRemoteServer,
  getRemoteStatus,
  regenerateRemotePin,
  setRemoteRequirePin,
  startRemoteServer,
  stopRemoteServer,
} from './remoteServer';

// Prevent Windows Media Foundation Camera Frame Server from throttling UVC capture cards
// (e.g. Canon R8 HDMI-to-USB) to ~5 FPS when DirectShow analog capture cards run concurrently.
// Does NOT affect Windows Graphics Capture (WGC) used for window/screen sources.
app.commandLine.appendSwitch('disable-features', 'MediaFoundationVideoCapture');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

let controlWindow: BrowserWindow | null = null;
let outputWindow: BrowserWindow | null = null;
let activeOutputDisplayId: number | null = null;
let lastSyncedState: unknown = null;

const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.webm', '.mkv', '.avi', '.m4v']);
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg']);

function getViewUrl(view: 'control' | 'output'): string | null {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    const sep = devUrl.includes('?') ? '&' : '?';
    return `${devUrl}${sep}view=${view}`;
  }
  return null;
}

function loadView(win: BrowserWindow, view: 'control' | 'output'): void {
  const previewTheme = process.env.LED_PREVIEW_THEME;
  const devUrl = getViewUrl(view);
  if (devUrl) {
    const extra = previewTheme ? `&previewTheme=${encodeURIComponent(previewTheme)}` : '';
    void win.loadURL(`${devUrl}${extra}`);
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    const query: Record<string, string> = { view };
    if (previewTheme && view === 'control') {
      query.previewTheme = previewTheme;
    }
    void win.loadFile(indexPath, { query });
  }
}

function mapDisplays(): DisplayInfo[] {
  const primary = screen.getPrimaryDisplay();
  const displays = screen.getAllDisplays();
  return displays.map((d, index) => ({
    id: d.id,
    label: d.label
      ? `${d.label} (${d.bounds.width}x${d.bounds.height})`
      : `Display ${index + 1} (${d.bounds.width}x${d.bounds.height})`,
    bounds: { ...d.bounds },
    workArea: { ...d.workArea },
    scaleFactor: d.scaleFactor,
    isPrimary: d.id === primary.id,
  }));
}

function resolveTargetDisplay(displayId?: number | null): Electron.Display {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  if (typeof displayId === 'number') {
    const found = displays.find((d) => d.id === displayId);
    if (found) return found;
  }
  const secondary = displays.find((d) => d.id !== primary.id);
  return secondary ?? primary;
}

function getOutputStatus(): OutputStatus {
  const isOpen = Boolean(outputWindow && !outputWindow.isDestroyed());
  return {
    open: isOpen,
    displayId: isOpen ? activeOutputDisplayId : null,
  };
}

function notifyOutputStatus(): void {
  const status = getOutputStatus();
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send('output:status-changed', status);
  }
  broadcastRemoteState(lastSyncedState, status);
}

function pushDisplaysChanged(): void {
  if (controlWindow && !controlWindow.isDestroyed()) {
    controlWindow.webContents.send('displays:changed', mapDisplays());
  }
}

async function captureProgramPreviewJpeg(): Promise<Buffer | null> {
  try {
    if (outputWindow && !outputWindow.isDestroyed() && outputWindow.isVisible()) {
      const image = await outputWindow.webContents.capturePage();
      if (image.isEmpty()) return null;
      const size = image.getSize();
      const resized =
        size.width > 640 ? image.resize({ width: 640, quality: 'good' }) : image;
      return resized.toJPEG(68);
    }

    if (controlWindow && !controlWindow.isDestroyed() && !controlWindow.isMinimized()) {
      const rect = (await controlWindow.webContents.executeJavaScript(`
        (() => {
          const el = document.querySelector('[data-program-stage="true"]');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return {
            x: Math.max(0, Math.round(r.left)),
            y: Math.max(0, Math.round(r.top)),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        })()
      `)) as { x: number; y: number; width: number; height: number } | null;

      if (!rect || rect.width < 20 || rect.height < 20) return null;
      const image = await controlWindow.webContents.capturePage(rect);
      if (image.isEmpty()) return null;
      const size = image.getSize();
      const resized =
        size.width > 640 ? image.resize({ width: 640, quality: 'good' }) : image;
      return resized.toJPEG(70);
    }
  } catch {
    return null;
  }
  return null;
}

function createControlWindow(): void {
  controlWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0b0c0e',
    title: 'LED Screen Studio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  loadView(controlWindow, 'control');

  controlWindow.on('closed', () => {
    controlWindow = null;
    if (outputWindow && !outputWindow.isDestroyed()) {
      outputWindow.close();
    }
    outputWindow = null;
    destroyAllBrowserSources();
    void destroyAllDshowStreams();
    void stopRemoteServer();
    app.quit();
  });
}

function openOutputWindow(displayId?: number): OutputStatus {
  const target = resolveTargetDisplay(displayId ?? activeOutputDisplayId);
  activeOutputDisplayId = target.id;
  const bounds = target.bounds;

  if (outputWindow && !outputWindow.isDestroyed()) {
    outputWindow.setFullScreen(false);
    outputWindow.setBounds(bounds);
    outputWindow.setFullScreen(true);
    outputWindow.setAlwaysOnTop(true, 'screen-saver');
    outputWindow.showInactive();
    notifyOutputStatus();
    return getOutputStatus();
  }

  outputWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    thickFrame: false,
    roundedCorners: false,
    transparent: false,
    backgroundColor: '#000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    autoHideMenuBar: true,
    resizable: true,
    movable: false,
    hasShadow: false,
    focusable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  outputWindow.setMenu(null);

  outputWindow.once('ready-to-show', () => {
    if (!outputWindow || outputWindow.isDestroyed()) return;
    outputWindow.setBounds(bounds);
    outputWindow.setFullScreen(true);
    outputWindow.setAlwaysOnTop(true, 'screen-saver');
    outputWindow.showInactive();
    if (lastSyncedState !== null) {
      outputWindow.webContents.send('state:update', lastSyncedState);
    }
  });

  outputWindow.on('closed', () => {
    outputWindow = null;
    notifyOutputStatus();
  });

  loadView(outputWindow, 'output');
  notifyOutputStatus();
  return getOutputStatus();
}

function closeOutputWindow(): void {
  if (outputWindow && !outputWindow.isDestroyed()) {
    outputWindow.close();
  }
  outputWindow = null;
  notifyOutputStatus();
}

function setOutputDisplay(displayId: number): void {
  const target = resolveTargetDisplay(displayId);
  activeOutputDisplayId = target.id;
  if (outputWindow && !outputWindow.isDestroyed()) {
    outputWindow.setFullScreen(false);
    outputWindow.setBounds(target.bounds);
    outputWindow.setFullScreen(true);
    outputWindow.setAlwaysOnTop(true, 'screen-saver');
  }
  notifyOutputStatus();
}

function registerMediaProtocol(): void {
  protocol.handle('media', (request) => {
    try {
      const parsed = new URL(request.url);
      let filePath = decodeURIComponent(parsed.pathname);
      if (process.platform === 'win32' && /^\/[A-Za-z]:/.test(filePath)) {
        filePath = filePath.slice(1);
      }
      const fileUrl = pathToFileURL(filePath).toString();
      return net.fetch(fileUrl, { headers: request.headers });
    } catch (err) {
      console.error('[media://] Error serving file:', request.url, err);
      return new Response('Not Found', { status: 404 });
    }
  });
}

function setupPermissions(): void {
  const allowed = new Set([
    'media',
    'display-capture',
    'fullscreen',
    'audioCapture',
    'videoCapture',
  ]);

  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(allowed.has(permission));
  });

  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    return allowed.has(permission);
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('displays:get', () => mapDisplays());

  ipcMain.handle('output:open', (_event, displayId?: number) => openOutputWindow(displayId));

  ipcMain.handle('output:close', () => {
    closeOutputWindow();
  });

  ipcMain.handle('output:set-display', (_event, displayId: number) => {
    setOutputDisplay(displayId);
  });

  ipcMain.handle('output:status', () => getOutputStatus());

  ipcMain.on('state:sync', (_event, state: unknown) => {
    lastSyncedState = state;
    if (outputWindow && !outputWindow.isDestroyed()) {
      outputWindow.webContents.send('state:update', state);
    }
    broadcastRemoteState(state, getOutputStatus());

    if (state && typeof state === 'object') {
      const s = state as {
        sources?: Array<{ id: string; type: string; muted?: boolean; volume?: number }>;
        liveSourceId?: string | null;
        masterMuted?: boolean;
        masterVolume?: number;
        blackout?: boolean;
      };
      const sources = Array.isArray(s.sources) ? s.sources : [];
      const activeBrowserIds = new Set(
        sources.filter((src) => src.type === 'browser').map((src) => src.id)
      );
      const liveSource = sources.find((src) => src.id === s.liveSourceId);
      const audible = Boolean(
        liveSource &&
          !s.blackout &&
          !s.masterMuted &&
          (s.masterVolume ?? 1) > 0 &&
          !liveSource.muted &&
          (liveSource.volume ?? 1) > 0
      );
      syncBrowserAudio(s.liveSourceId ?? null, audible, activeBrowserIds);
    }
  });

  ipcMain.handle(
    'browser:get-stream-id',
    (event, sourceId: string, url: string, zoomFactor?: number) => {
      return getBrowserMediaSourceId(sourceId, url, event.sender, zoomFactor);
    }
  );

  ipcMain.handle(
    'browser:interact',
    (_event, sourceId: string, url: string, title?: string) => {
      openBrowserInteract(sourceId, url, title);
    }
  );

  ipcMain.handle('browser:navigate', (_event, sourceId: string, url: string) => {
    navigateBrowserSource(sourceId, url);
  });

  ipcMain.handle('browser:reload', (_event, sourceId: string) => {
    reloadBrowserSource(sourceId);
  });

  ipcMain.handle('browser:back', (_event, sourceId: string) => {
    goBackBrowserSource(sourceId);
  });

  ipcMain.handle('browser:forward', (_event, sourceId: string) => {
    goForwardBrowserSource(sourceId);
  });

  ipcMain.handle('browser:set-zoom', (_event, sourceId: string, zoomFactor: number) => {
    setBrowserZoom(sourceId, zoomFactor);
  });

  ipcMain.handle('browser:destroy', (_event, sourceId: string) => {
    destroyBrowserSource(sourceId);
  });

  ipcMain.on('output:ready', () => {
    if (outputWindow && !outputWindow.isDestroyed() && lastSyncedState !== null) {
      outputWindow.webContents.send('state:update', lastSyncedState);
    }
    if (controlWindow && !controlWindow.isDestroyed()) {
      controlWindow.webContents.send('output:ready');
    }
  });

  ipcMain.handle('sources:list-desktop', async (): Promise<DesktopSourceInfo[]> => {
    const sources = await desktopCapturer.getSources({
      types: ['window', 'screen'],
      thumbnailSize: { width: 320, height: 180 },
      fetchWindowIcons: true,
    });
    return sources.map((s) => ({
      id: s.id,
      name: s.name,
      thumbnailDataUrl: s.thumbnail.toDataURL(),
      appIconDataUrl: s.appIcon ? s.appIcon.toDataURL() : null,
      kind: s.id.startsWith('screen:') ? 'screen' : 'window',
    }));
  });

  ipcMain.handle('dialog:pick-media', async (): Promise<PickedMediaFile[]> => {
    const parent = controlWindow && !controlWindow.isDestroyed() ? controlWindow : undefined;
    const options: Electron.OpenDialogOptions = {
      title: 'เลือกไฟล์วิดีโอหรือรูปภาพ',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Media Files (Video & Image)',
          extensions: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'png', 'jpg', 'jpeg', 'webp', 'gif'],
        },
        {
          name: 'Videos',
          extensions: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'],
        },
        {
          name: 'Images',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
        },
      ],
    };
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);

    if (result.canceled) return [];

    return result.filePaths
      .map((filePath): PickedMediaFile | null => {
        const ext = path.extname(filePath).toLowerCase();
        const kind = VIDEO_EXTENSIONS.has(ext)
          ? 'video'
          : IMAGE_EXTENSIONS.has(ext)
          ? 'image'
          : null;
        if (!kind) return null;
        return {
          path: filePath,
          name: path.basename(filePath),
          kind,
        };
      })
      .filter((item): item is PickedMediaFile => item !== null);
  });

  ipcMain.handle('dialog:pick-image', async (): Promise<string | null> => {
    const parent = controlWindow && !controlWindow.isDestroyed() ? controlWindow : undefined;
    const options: Electron.OpenDialogOptions = {
      title: 'เลือกไฟล์โลโก้ (รูปภาพ PNG/GIF หรือ วิดีโอ WebM/MP4/MOV)',
      properties: ['openFile'],
      filters: [
        {
          name: 'Logo Media (Image & Video)',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'webm', 'mp4', 'mov', 'm4v', 'mkv'],
        },
        {
          name: 'Videos (WebM Alpha, MP4, MOV)',
          extensions: ['webm', 'mp4', 'mov', 'm4v', 'mkv'],
        },
        {
          name: 'Images',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'],
        },
      ],
    };
    const result = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('store:load', () => loadState());
  ipcMain.handle('store:save', (_event, state: unknown) => {
    saveState(state);
  });

  ipcMain.handle('remote:status', () => getRemoteStatus());
  ipcMain.handle('remote:start', (_event, port?: number) => startRemoteServer(port));
  ipcMain.handle('remote:stop', () => stopRemoteServer());
  ipcMain.handle('remote:regenerate-pin', () => regenerateRemotePin());
  ipcMain.handle('remote:set-require-pin', (_event, requirePin: boolean) =>
    setRemoteRequirePin(requirePin)
  );

  ipcMain.handle('dshow:list-devices', () => listDshowDevices());
  ipcMain.handle('dshow:ensure-stream', (_event, sourceId: string, config: DshowSourceConfig) =>
    ensureDshowStream(sourceId, config)
  );
  ipcMain.handle('dshow:stop-stream', (_event, sourceId: string) => {
    stopDshowStream(sourceId);
  });
  ipcMain.handle('dshow:status', (_event, sourceId: string) => getDshowStatus(sourceId));
  ipcMain.handle(
    'dshow:open-dialog',
    (_event, sourceId: string, deviceName: string, dialogType: 'crossbar' | 'video') =>
      openDshowDialog(sourceId, deviceName, dialogType)
  );

  ipcMain.handle('mediamtx:ensure', (_event, streamPath?: string) =>
    ensureMediamtxRunning(streamPath)
  );
  ipcMain.handle('mediamtx:status', (_event, streamPath?: string) =>
    getMediamtxStatus(streamPath)
  );
  ipcMain.handle('mediamtx:path-status', (_event, streamPath: string) =>
    getMediamtxPathStatus(streamPath)
  );

  ipcMain.handle('updater:status', () => getUpdateStatus());
  ipcMain.handle('updater:check', () => checkForUpdates());
  ipcMain.handle('updater:download', () => downloadUpdate());
  ipcMain.handle('updater:cancel', () => cancelUpdateDownload());
  ipcMain.handle('updater:install', () => installDownloadedUpdate());
  ipcMain.handle('updater:open-releases', () => {
    openReleasesPage();
  });
}

app.whenReady().then(() => {
  registerMediaProtocol();
  setupPermissions();
  configureRemoteServer({
    onCommand: (cmd) => {
      if (controlWindow && !controlWindow.isDestroyed()) {
        controlWindow.webContents.send('remote:command', cmd);
      }
    },
    onStatusChange: (status) => {
      if (controlWindow && !controlWindow.isDestroyed()) {
        controlWindow.webContents.send('remote:status-changed', status);
      }
    },
    capturePreview: captureProgramPreviewJpeg,
    getOutputStatus,
    getLatestState: () => lastSyncedState,
  });
  configureUpdater((status) => {
    if (controlWindow && !controlWindow.isDestroyed()) {
      controlWindow.webContents.send('updater:status-changed', status);
    }
  });
  registerIpcHandlers();
  createControlWindow();

  // Silent auto-check for updates 4s after startup
  setTimeout(() => {
    void checkForUpdates();
  }, 4000);

  screen.on('display-added', pushDisplaysChanged);
  screen.on('display-removed', pushDisplaysChanged);
  screen.on('display-metrics-changed', pushDisplaysChanged);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createControlWindow();
    }
  });
});

app.on('before-quit', () => {
  destroyAllBrowserSources();
  void destroyAllDshowStreams();
  destroyMediamtx();
  void stopRemoteServer();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
