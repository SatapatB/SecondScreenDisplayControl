import { BrowserWindow, screen, type WebContents } from 'electron';

const browserWindows = new Map<string, BrowserWindow>();
const destroyingIds = new Set<string>();
const positionedIds = new Set<string>();
let isQuitting = false;

function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'https://www.youtube.com';
  if (/^[a-zA-Z]+:\/\//.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function ensureBrowserSource(
  sourceId: string,
  url: string,
  zoomFactor = 1
): BrowserWindow {
  const existing = browserWindows.get(sourceId);
  if (existing && !existing.isDestroyed()) {
    return existing;
  }

  const targetUrl = normalizeUrl(url);
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    useContentSize: true,
    fullscreenable: false,
    show: false,
    paintWhenInitiallyHidden: true,
    title: 'ควบคุมหน้าเว็บ - LED Screen Studio',
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    webPreferences: {
      partition: 'persist:browser-sources',
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.webContents.setAudioMuted(true);

  win.webContents.once('did-finish-load', () => {
    if (!win.isDestroyed()) {
      win.webContents.setZoomFactor(Math.max(0.25, Math.min(3, zoomFactor || 1)));
    }
  });

  win.on('enter-full-screen', () => {
    if (!win.isDestroyed()) {
      win.setFullScreen(false);
    }
  });

  win.on('close', (event) => {
    if (!isQuitting && !destroyingIds.has(sourceId)) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    browserWindows.delete(sourceId);
    destroyingIds.delete(sourceId);
    positionedIds.delete(sourceId);
  });

  browserWindows.set(sourceId, win);
  void win.loadURL(targetUrl);
  return win;
}

export function getBrowserMediaSourceId(
  sourceId: string,
  url: string,
  requester: WebContents,
  zoomFactor = 1
): string {
  const win = ensureBrowserSource(sourceId, url, zoomFactor);
  return win.webContents.getMediaSourceId(requester);
}

export function openBrowserInteract(
  sourceId: string,
  url: string,
  title?: string
): void {
  const win = ensureBrowserSource(sourceId, url);
  if (title) {
    win.setTitle(`ควบคุมหน้าเว็บ: ${title} - LED Screen Studio`);
  }

  if (!positionedIds.has(sourceId)) {
    const primary = screen.getPrimaryDisplay();
    const wa = primary.workArea;
    const maxW = Math.min(1280, Math.max(640, wa.width - 80));
    const maxH = Math.min(720, Math.max(360, wa.height - 100));
    const width = Math.min(maxW, Math.round((maxH * 16) / 9));
    const height = Math.round((width * 9) / 16);
    const x = wa.x + Math.round((wa.width - width) / 2);
    const y = wa.y + Math.round((wa.height - height) / 2);
    win.setContentSize(width, height);
    win.setPosition(x, y);
    positionedIds.add(sourceId);
  }

  win.show();
  win.focus();
}

export function navigateBrowserSource(sourceId: string, url: string): void {
  const win = ensureBrowserSource(sourceId, url);
  void win.loadURL(normalizeUrl(url));
}

export function reloadBrowserSource(sourceId: string): void {
  const win = browserWindows.get(sourceId);
  if (win && !win.isDestroyed()) {
    win.webContents.reload();
  }
}

export function goBackBrowserSource(sourceId: string): void {
  const win = browserWindows.get(sourceId);
  if (win && !win.isDestroyed() && win.webContents.canGoBack()) {
    win.webContents.goBack();
  }
}

export function goForwardBrowserSource(sourceId: string): void {
  const win = browserWindows.get(sourceId);
  if (win && !win.isDestroyed() && win.webContents.canGoForward()) {
    win.webContents.goForward();
  }
}

export function setBrowserZoom(sourceId: string, zoomFactor: number): void {
  const win = browserWindows.get(sourceId);
  if (win && !win.isDestroyed()) {
    win.webContents.setZoomFactor(Math.max(0.25, Math.min(3, zoomFactor || 1)));
  }
}

export function destroyBrowserSource(sourceId: string): void {
  const win = browserWindows.get(sourceId);
  if (!win) return;
  destroyingIds.add(sourceId);
  if (!win.isDestroyed()) {
    win.destroy();
  }
  browserWindows.delete(sourceId);
  destroyingIds.delete(sourceId);
  positionedIds.delete(sourceId);
}

export function syncBrowserAudio(
  activeLiveSourceId: string | null,
  audible: boolean,
  activeBrowserIds: Set<string>
): void {
  for (const [id, win] of Array.from(browserWindows.entries())) {
    if (!activeBrowserIds.has(id)) {
      destroyBrowserSource(id);
      continue;
    }
    if (!win.isDestroyed()) {
      const shouldBeAudible = audible && id === activeLiveSourceId;
      win.webContents.setAudioMuted(!shouldBeAudible);
    }
  }
}

export function destroyAllBrowserSources(): void {
  isQuitting = true;
  for (const [id, win] of Array.from(browserWindows.entries())) {
    destroyingIds.add(id);
    if (!win.isDestroyed()) {
      win.destroy();
    }
  }
  browserWindows.clear();
  destroyingIds.clear();
  positionedIds.clear();
}
