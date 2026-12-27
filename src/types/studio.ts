export type SourceType = 'media' | 'camera' | 'desktop' | 'browser' | 'timer' | 'dshow' | 'stream';

export type ScalingMode = 'contain' | 'cover' | 'fill';

export type TransitionType = 'cut' | 'fade';

export type StageMonitorSize = 'sm' | 'md' | 'lg';

export type ThemeMode = 'dark' | 'light';

export type CornerPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type MediaLoopMode = 'one' | 'all' | 'off';

export interface MediaItem {
  id: string;
  path: string;
  name: string;
  kind: 'video' | 'image';
}

export interface StudioSource {
  id: string;
  name: string;
  type: SourceType;
  muted: boolean;
  volume: number;
  media?: {
    items: MediaItem[];
    currentIndex: number;
    loop: boolean;
    autoAdvance: boolean;
    loopMode?: MediaLoopMode;
    imageDurationSec: number;
    isPlaying: boolean;
  };
  camera?: {
    deviceId: string;
    deviceLabel: string;
  };
  desktop?: {
    desktopSourceId: string;
    sourceName: string;
    kind: 'screen' | 'window';
  };
  browser?: {
    url: string;
    zoomFactor: number;
  };
  timerConfig?: {
    backgroundColor: string;
    label: string;
  };
  dshow?: DshowSourceConfig;
  stream?: StreamSourceConfig;
}

export type TimerMode = 'countdown' | 'countup';

export interface TimerState {
  mode?: TimerMode;
  configuredMs: number;
  remainingMs: number;
  elapsedMs?: number;
  startTimestamp?: number;
  countUpLimitMs?: number;
  countUpBlink?: boolean;
  isRunning: boolean;
  isExpired: boolean;
  endTimestamp: number;
}

export interface OverlayState {
  ticker: {
    enabled: boolean;
    text: string;
    position: 'top' | 'bottom';
    mode: 'scroll' | 'static';
    speedSec: number;
    bgColor: string;
    textColor: string;
    fontSizePx: number;
  };
  clock: {
    enabled: boolean;
    position: CornerPosition;
    showSeconds: boolean;
    showDate: boolean;
  };
  logo: {
    enabled: boolean;
    path: string;
    position: CornerPosition;
    widthPx: number;
    opacity: number;
    blendScreen: boolean;
  };
  timerPip: {
    enabled: boolean;
    position: CornerPosition;
    scale: number;
  };
}

export interface StudioState {
  sources: StudioSource[];
  liveSourceId: string | null;
  previewSourceId: string | null;
  selectedSourceId: string | null;
  studioMode: boolean;
  scaling: ScalingMode;
  transitionType: TransitionType;
  transitionDurationMs: number;
  blackout: boolean;
  freeze: boolean;
  masterMuted: boolean;
  masterVolume: number;
  selectedDisplayId: number | null;
  sourceCardWidthPx?: number;
  stageMonitorSize?: StageMonitorSize;
  stageMonitorScale?: number;
  theme?: ThemeMode;
  timer: TimerState;
  overlays: OverlayState;
}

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

export interface DshowDeviceInfo {
  name: string;
  alternativeName?: string;
}

export interface DshowSourceConfig {
  deviceName: string;
  crossbarPin: number;
  videoStandard: 'auto' | 'pal' | 'ntsc';
  deinterlace: boolean;
}

export interface DshowSessionStatus {
  status: 'stopped' | 'starting' | 'streaming' | 'error';
  error: string | null;
  streamUrl: string | null;
}

export interface StreamSourceConfig {
  streamPath: string;
  preset?: 'dji' | 'phone' | 'custom';
}

export interface StreamNetworkEndpoint {
  name: string;
  address: string;
  kind: 'wifi' | 'hotspot' | 'lan' | 'tailscale' | 'other';
  rtmpUrl: string;
  srtUrl: string;
  qrDataUrl: string;
}

export interface MediamtxStatus {
  running: boolean;
  binaryFound: boolean;
  error: string | null;
  rtmpPort: number;
  srtPort: number;
  webrtcPort: number;
  endpoints: StreamNetworkEndpoint[];
  activePaths: string[];
}

export interface MediamtxPathStatus {
  running: boolean;
  ready: boolean;
  streamPath: string;
  whepUrl: string;
  sourceType: string | null;
  tracks: string[];
  bytesReceived: number;
  readersCount: number;
  error: string | null;
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export interface UpdateStatus {
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion: string | null;
  releaseName: string | null;
  releaseNotes: string | null;
  releaseUrl: string;
  publishedAt: string | null;
  assetName: string | null;
  assetSize: number;
  downloadProgress: number;
  downloadedBytes: number;
  totalBytes: number;
  downloadedFilePath: string | null;
  isPortable: boolean;
  isPackaged: boolean;
  error: string | null;
  lastCheckedAt: number | null;
}

export interface RemoteNetworkUrl {
  name: string;
  address: string;
  url: string;
  qrDataUrl: string;
}

export interface RemoteStatus {
  running: boolean;
  port: number;
  pin: string;
  requirePin: boolean;
  urls: RemoteNetworkUrl[];
  clientCount: number;
  error: string | null;
}

export type RemoteCommand =
  | { type: 'activateSource'; sourceId: string }
  | { type: 'take' }
  | { type: 'toggleBlackout' }
  | { type: 'toggleFreeze' }
  | { type: 'toggleStudioMode' }
  | { type: 'setTransitionType'; transitionType: TransitionType }
  | { type: 'toggleOutput' }
  | { type: 'setMasterVolume'; volume: number }
  | { type: 'toggleMasterMute' }
  | { type: 'mediaTogglePlay'; sourceId: string }
  | { type: 'mediaPrev'; sourceId: string }
  | { type: 'mediaNext'; sourceId: string }
  | { type: 'mediaCycleLoop'; sourceId: string }
  | { type: 'mediaSelectIndex'; sourceId: string; index: number }
  | { type: 'timerStart' }
  | { type: 'timerPause' }
  | { type: 'timerReset' }
  | { type: 'timerAdjust'; deltaMs: number }
  | { type: 'timerSetMode'; mode: TimerMode }
  | { type: 'timerSetTime'; minutes: number; seconds: number }
  | { type: 'timerToggleCountUpBlink'; enabled: boolean }
  | { type: 'overlayToggle'; key: 'ticker' | 'clock' | 'logo' | 'timerPip' }
  | { type: 'overlayTickerText'; text: string }
  | { type: 'overlayTimerPipScale'; scale: number };

export interface LedApi {
  getDisplays: () => Promise<DisplayInfo[]>;
  onDisplaysChanged: (cb: (displays: DisplayInfo[]) => void) => () => void;
  openOutput: (displayId?: number) => Promise<OutputStatus>;
  closeOutput: () => Promise<void>;
  setOutputDisplay: (displayId: number) => Promise<void>;
  getOutputStatus: () => Promise<OutputStatus>;
  onOutputStatusChanged: (cb: (status: OutputStatus) => void) => () => void;
  syncStateToOutput: (state: StudioState) => void;
  onStudioState: (cb: (state: StudioState) => void) => () => void;
  notifyOutputReady: () => void;
  onOutputReady: (cb: () => void) => () => void;
  listDesktopSources: () => Promise<DesktopSourceInfo[]>;
  pickMediaFiles: () => Promise<PickedMediaFile[]>;
  pickImageFile: () => Promise<string | null>;
  loadPersistedState: () => Promise<Partial<StudioState> | null>;
  savePersistedState: (state: StudioState) => Promise<void>;
  getBrowserStreamId: (
    sourceId: string,
    url: string,
    zoomFactor?: number
  ) => Promise<string>;
  openBrowserInteract: (sourceId: string, url: string, title?: string) => Promise<void>;
  navigateBrowserSource: (sourceId: string, url: string) => Promise<void>;
  reloadBrowserSource: (sourceId: string) => Promise<void>;
  goBackBrowserSource: (sourceId: string) => Promise<void>;
  goForwardBrowserSource: (sourceId: string) => Promise<void>;
  setBrowserZoom: (sourceId: string, zoomFactor: number) => Promise<void>;
  destroyBrowserSource: (sourceId: string) => Promise<void>;
  getPathForFile: (file: File) => string;
  getRemoteStatus: () => Promise<RemoteStatus>;
  startRemoteServer: (port?: number) => Promise<RemoteStatus>;
  stopRemoteServer: () => Promise<RemoteStatus>;
  regenerateRemotePin: () => Promise<RemoteStatus>;
  setRemoteRequirePin: (requirePin: boolean) => Promise<RemoteStatus>;
  onRemoteStatusChanged: (cb: (status: RemoteStatus) => void) => () => void;
  onRemoteCommand: (cb: (cmd: RemoteCommand) => void) => () => void;
  listDshowDevices: () => Promise<DshowDeviceInfo[]>;
  ensureDshowStream: (
    sourceId: string,
    config: DshowSourceConfig
  ) => Promise<{ streamUrl: string; configKey: string }>;
  stopDshowStream: (sourceId: string) => Promise<void>;
  getDshowStatus: (sourceId: string) => Promise<DshowSessionStatus>;
  openDshowDialog: (
    sourceId: string,
    deviceName: string,
    dialogType: 'crossbar' | 'video'
  ) => Promise<{ ok: boolean; error?: string }>;
  ensureMediamtx: (streamPath?: string) => Promise<MediamtxStatus>;
  getMediamtxStatus: (streamPath?: string) => Promise<MediamtxStatus>;
  getMediamtxPathStatus: (streamPath: string) => Promise<MediamtxPathStatus>;
  getUpdateStatus: () => Promise<UpdateStatus>;
  checkForUpdates: () => Promise<UpdateStatus>;
  downloadUpdate: () => Promise<UpdateStatus>;
  cancelUpdateDownload: () => Promise<UpdateStatus>;
  installDownloadedUpdate: () => Promise<{ ok: boolean; error?: string }>;
  openReleasesPage: () => Promise<void>;
  onUpdateStatusChanged: (cb: (status: UpdateStatus) => void) => () => void;
}

declare global {
  interface Window {
    ledApi: LedApi;
  }
}
