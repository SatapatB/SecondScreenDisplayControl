import type { StudioState } from '../types/studio';

export function createDefaultState(): StudioState {
  const defaultConfiguredMs = 10 * 60 * 1000;
  return {
    sources: [
      {
        id: 'source-timer-default',
        name: 'Countdown Timer',
        type: 'timer',
        muted: true,
        volume: 1,
        timerConfig: {
          backgroundColor: '#000000',
          label: '',
        },
      },
    ],
    liveSourceId: 'source-timer-default',
    previewSourceId: 'source-timer-default',
    selectedSourceId: 'source-timer-default',
    studioMode: false,
    scaling: 'contain',
    transitionType: 'fade',
    transitionDurationMs: 400,
    blackout: false,
    freeze: false,
    masterMuted: false,
    masterVolume: 1,
    selectedDisplayId: null,
    sourceCardWidthPx: 210,
    stageMonitorSize: 'md',
    stageMonitorScale: 75,
    theme: 'dark',
    timer: {
      mode: 'countdown',
      configuredMs: defaultConfiguredMs,
      remainingMs: defaultConfiguredMs,
      elapsedMs: 0,
      startTimestamp: 0,
      countUpLimitMs: defaultConfiguredMs,
      countUpBlink: false,
      isRunning: false,
      isExpired: false,
      endTimestamp: 0,
    },
    overlays: {
      ticker: {
        enabled: false,
        text: 'ยินดีต้อนรับเข้าสู่การนำเสนอ — Welcome to LED Screen Studio',
        position: 'bottom',
        mode: 'scroll',
        speedSec: 18,
        bgColor: 'rgba(15, 23, 42, 0.88)',
        textColor: '#ffffff',
        fontSizePx: 28,
      },
      clock: {
        enabled: false,
        position: 'top-right',
        showSeconds: true,
        showDate: false,
      },
      logo: {
        enabled: false,
        path: '',
        position: 'top-left',
        widthPx: 140,
        opacity: 0.95,
        blendScreen: false,
      },
      timerPip: {
        enabled: false,
        position: 'bottom-right',
        scale: 1,
      },
    },
  };
}

export function mergePersistedState(raw: Partial<StudioState> | null | undefined): StudioState {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const sources = Array.isArray(raw.sources) && raw.sources.length > 0 ? raw.sources : base.sources;
  const firstSourceId = sources[0]?.id ?? null;

  const liveSourceId =
    raw.liveSourceId && sources.some((s) => s.id === raw.liveSourceId)
      ? raw.liveSourceId
      : firstSourceId;
  const previewSourceId =
    raw.previewSourceId && sources.some((s) => s.id === raw.previewSourceId)
      ? raw.previewSourceId
      : liveSourceId;
  const selectedSourceId =
    raw.selectedSourceId && sources.some((s) => s.id === raw.selectedSourceId)
      ? raw.selectedSourceId
      : liveSourceId;

  const mergedTimer = {
    ...base.timer,
    ...(raw.timer ?? {}),
  };
  if (mergedTimer.isRunning) {
    if (mergedTimer.mode === 'countup') {
      mergedTimer.elapsedMs = Math.max(
        0,
        Date.now() - (mergedTimer.startTimestamp || Date.now())
      );
    } else {
      const remaining = Math.max(0, mergedTimer.endTimestamp - Date.now());
      mergedTimer.remainingMs = remaining;
      if (remaining === 0) {
        mergedTimer.isRunning = false;
        mergedTimer.isExpired = true;
      }
    }
  }

  return {
    ...base,
    ...raw,
    sources,
    liveSourceId,
    previewSourceId,
    selectedSourceId,
    timer: mergedTimer,
    overlays: {
      ticker: { ...base.overlays.ticker, ...(raw.overlays?.ticker ?? {}) },
      clock: { ...base.overlays.clock, ...(raw.overlays?.clock ?? {}) },
      logo: { ...base.overlays.logo, ...(raw.overlays?.logo ?? {}) },
      timerPip: { ...base.overlays.timerPip, ...(raw.overlays?.timerPip ?? {}) },
    },
  };
}
