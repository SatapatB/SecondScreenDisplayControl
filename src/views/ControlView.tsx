import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Monitor, MonitorOff } from 'lucide-react';
import type {
  DisplayInfo,
  OutputStatus,
  OverlayState,
  PickedMediaFile,
  RemoteCommand,
  RemoteStatus,
  StudioSource,
  StudioState,
  ThemeMode,
  TimerMode,
  UpdateStatus,
} from '../types/studio';
import { createDefaultState, mergePersistedState } from '../utils/defaultState';
import { applyMediaLoopMode, resolveMediaLoopMode } from '../utils/mediaUrl';
import { CommandHeader, type CategoryFilter } from '../components/control/CommandHeader';
import { MonitorsBar } from '../components/control/MonitorsBar';
import { MultiviewGrid } from '../components/control/MultiviewGrid';
import { TimerAudioColumn } from '../components/control/TimerAudioColumn';
import { InspectorPanel } from '../components/control/InspectorPanel';
import { AddEditSourceModal } from '../components/control/AddEditSourceModal';
import { RemoteControlModal } from '../components/control/RemoteControlModal';
import { UpdateModal } from '../components/control/UpdateModal';

const INITIAL_UPDATE_STATUS: UpdateStatus = {
  phase: 'idle',
  currentVersion: '1.0.17',
  latestVersion: null,
  releaseName: null,
  releaseNotes: null,
  releaseUrl: 'https://github.com/SatapatB/SecondScreenDisplayControl/releases',
  publishedAt: null,
  assetName: null,
  assetSize: 0,
  downloadProgress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  downloadedFilePath: null,
  isPortable: false,
  isPackaged: false,
  error: null,
  lastCheckedAt: null,
};

const INITIAL_REMOTE_STATUS: RemoteStatus = {
  running: false,
  port: 3456,
  pin: '0000',
  requirePin: true,
  urls: [],
  clientCount: 0,
  error: null,
};

export const ControlView: React.FC = () => {
  const [state, setState] = useState<StudioState>(() => createDefaultState());
  const [hydrated, setHydrated] = useState(false);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [outputStatus, setOutputStatus] = useState<OutputStatus>({
    open: false,
    displayId: null,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [remoteModalOpen, setRemoteModalOpen] = useState(false);
  const [remoteStatus, setRemoteStatus] = useState<RemoteStatus>(INITIAL_REMOTE_STATUS);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>(INITIAL_UPDATE_STATUS);
  const [editingSource, setEditingSource] = useState<StudioSource | null>(null);
  const [refreshNonceMap, setRefreshNonceMap] = useState<Record<string, number>>({});
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const stateRef = useRef(state);
  stateRef.current = state;
  const outputStatusRef = useRef(outputStatus);
  outputStatusRef.current = outputStatus;

  // Initial load: displays, output status, persisted state
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      const [loadedDisplays, status, saved, initialRemote, initialUpdate] = await Promise.all([
        window.ledApi.getDisplays(),
        window.ledApi.getOutputStatus(),
        window.ledApi.loadPersistedState(),
        window.ledApi.getRemoteStatus(),
        window.ledApi.getUpdateStatus(),
      ]);
      if (!mounted) return;

      setDisplays(loadedDisplays);
      setOutputStatus(status);
      setRemoteStatus(initialRemote);
      setUpdateStatus(initialUpdate);

      const merged = mergePersistedState(saved);
      const validDisplayIds = new Set(loadedDisplays.map((d) => d.id));
      if (!merged.selectedDisplayId || !validDisplayIds.has(merged.selectedDisplayId)) {
        const extendDisplay = loadedDisplays.find((d) => !d.isPrimary) ?? loadedDisplays[0];
        merged.selectedDisplayId = extendDisplay ? extendDisplay.id : null;
      }

      setState(merged);
      setHydrated(true);
      window.ledApi.syncStateToOutput(merged);
    };

    void init();

    const unsubDisplays = window.ledApi.onDisplaysChanged((nextDisplays) => {
      setDisplays(nextDisplays);
    });
    const unsubStatus = window.ledApi.onOutputStatusChanged((nextStatus) => {
      setOutputStatus(nextStatus);
    });
    const unsubReady = window.ledApi.onOutputReady(() => {
      window.ledApi.syncStateToOutput(stateRef.current);
    });
    const unsubRemoteStatus = window.ledApi.onRemoteStatusChanged((nextRemote) => {
      setRemoteStatus(nextRemote);
    });
    const unsubUpdateStatus = window.ledApi.onUpdateStatusChanged((nextUpdate) => {
      setUpdateStatus(nextUpdate);
    });

    return () => {
      mounted = false;
      unsubDisplays();
      unsubStatus();
      unsubReady();
      unsubRemoteStatus();
      unsubUpdateStatus();
    };
  }, []);

  // Sync state to Output Window on every change & debounced auto-save
  useEffect(() => {
    if (!hydrated) return;
    window.ledApi.syncStateToOutput(state);

    const saveTimer = window.setTimeout(() => {
      void window.ledApi.savePersistedState(state);
    }, 500);

    return () => window.clearTimeout(saveTimer);
  }, [state, hydrated]);

  // Authoritative Countdown Timer expiry detector (only for countdown mode)
  useEffect(() => {
    if ((state.timer.mode ?? 'countdown') !== 'countdown' || !state.timer.isRunning) return;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, stateRef.current.timer.endTimestamp - Date.now());
      if (remaining === 0) {
        setState((prev) => {
          if (!prev.timer.isRunning || (prev.timer.mode ?? 'countdown') !== 'countdown') {
            return prev;
          }
          return {
            ...prev,
            timer: {
              ...prev.timer,
              remainingMs: 0,
              isRunning: false,
              isExpired: true,
            },
          };
        });
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [state.timer.mode, state.timer.isRunning, state.timer.endTimestamp]);

  // Image slideshow auto-advance for active Media source
  const liveMediaSource = state.sources.find(
    (s) => s.id === state.liveSourceId && s.type === 'media'
  );
  const currentMediaItem =
    liveMediaSource?.media && liveMediaSource.media.items.length > 0
      ? liveMediaSource.media.items[
          liveMediaSource.media.currentIndex % liveMediaSource.media.items.length
        ]
      : null;

  useEffect(() => {
    const loopMode = resolveMediaLoopMode(liveMediaSource?.media);
    if (
      !liveMediaSource ||
      !liveMediaSource.media ||
      !liveMediaSource.media.isPlaying ||
      loopMode !== 'all' ||
      !currentMediaItem ||
      currentMediaItem.kind !== 'image' ||
      liveMediaSource.media.items.length <= 1
    ) {
      return;
    }

    const durationMs = Math.max(2000, (liveMediaSource.media.imageDurationSec || 8) * 1000);
    const id = window.setTimeout(() => {
      setState((prev) => ({
        ...prev,
        sources: prev.sources.map((src) => {
          if (src.id !== liveMediaSource.id || !src.media) return src;
          if (resolveMediaLoopMode(src.media) !== 'all') return src;
          const total = src.media.items.length;
          if (total <= 1) return src;
          const nextIdx = (src.media.currentIndex + 1) % total;
          return {
            ...src,
            media: { ...src.media, currentIndex: nextIdx },
          };
        }),
      }));
    }, durationMs);

    return () => window.clearTimeout(id);
  }, [
    liveMediaSource?.id,
    liveMediaSource?.media?.currentIndex,
    liveMediaSource?.media?.isPlaying,
    liveMediaSource?.media?.autoAdvance,
    liveMediaSource?.media?.imageDurationSec,
    liveMediaSource?.media?.loop,
    liveMediaSource?.media?.loopMode,
    currentMediaItem?.id,
    currentMediaItem?.kind,
  ]);

  // Actions
  const handleActivateSource = useCallback((id: string) => {
    setState((prev) => {
      if (prev.studioMode) {
        return { ...prev, previewSourceId: id, selectedSourceId: id };
      }
      return {
        ...prev,
        liveSourceId: id,
        previewSourceId: id,
        selectedSourceId: id,
      };
    });
  }, []);

  const handleTake = useCallback(() => {
    setState((prev) => {
      if (!prev.studioMode || !prev.previewSourceId) return prev;
      const oldLive = prev.liveSourceId;
      return {
        ...prev,
        liveSourceId: prev.previewSourceId,
        previewSourceId: oldLive ?? prev.previewSourceId,
      };
    });
  }, []);

  const handleToggleBlackout = useCallback(() => {
    setState((prev) => ({ ...prev, blackout: !prev.blackout }));
  }, []);

  const handleToggleFreeze = useCallback(() => {
    setState((prev) => ({ ...prev, freeze: !prev.freeze }));
  }, []);

  const handleMediaEnded = useCallback((sourceId: string) => {
    setState((prev) => ({
      ...prev,
      sources: prev.sources.map((src) => {
        if (src.id !== sourceId || !src.media) return src;
        const total = src.media.items.length;
        if (total === 0) return src;

        const loopMode = resolveMediaLoopMode(src.media);
        if (loopMode === 'one') {
          return { ...src, media: { ...src.media, isPlaying: true } };
        }
        if (loopMode === 'off') {
          return { ...src, media: { ...src.media, isPlaying: false } };
        }
        const nextIdx = (src.media.currentIndex + 1) % total;
        return {
          ...src,
          media: {
            ...src.media,
            currentIndex: nextIdx,
            isPlaying: true,
          },
        };
      }),
    }));
  }, []);

  // Keyboard shortcuts: 1-9, Space (TAKE), B (Blackout), F (Freeze)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen || remoteModalOpen) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() ?? '';
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        const src = stateRef.current.sources[idx];
        if (src) {
          e.preventDefault();
          handleActivateSource(src.id);
        }
      } else if (e.code === 'Space') {
        if (stateRef.current.studioMode) {
          e.preventDefault();
          handleTake();
        }
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleToggleBlackout();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleFreeze();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, remoteModalOpen, handleActivateSource, handleTake, handleToggleBlackout, handleToggleFreeze]);

  const handleSelectDisplay = async (displayId: number) => {
    setState((prev) => ({ ...prev, selectedDisplayId: displayId }));
    if (outputStatus.open) {
      await window.ledApi.setOutputDisplay(displayId);
    }
  };

  const handleRefreshDisplays = async () => {
    const list = await window.ledApi.getDisplays();
    setDisplays(list);
  };

  const handleToggleOutput = async () => {
    if (outputStatus.open) {
      await window.ledApi.closeOutput();
    } else {
      await window.ledApi.openOutput(state.selectedDisplayId ?? undefined);
    }
  };

  const handleSaveSource = (saved: StudioSource) => {
    const existing = state.sources.find((s) => s.id === saved.id);
    if (existing?.type === 'browser' && saved.type === 'browser') {
      if (existing.browser?.url !== saved.browser?.url && saved.browser?.url) {
        void window.ledApi.navigateBrowserSource(saved.id, saved.browser.url);
      }
      if (existing.browser?.zoomFactor !== saved.browser?.zoomFactor && saved.browser) {
        void window.ledApi.setBrowserZoom(saved.id, saved.browser.zoomFactor);
      }
    }

    setState((prev) => {
      const exists = prev.sources.some((s) => s.id === saved.id);
      const nextSources = exists
        ? prev.sources.map((s) => (s.id === saved.id ? saved : s))
        : [...prev.sources, saved];
      return {
        ...prev,
        sources: nextSources,
        selectedSourceId: saved.id,
        liveSourceId: prev.liveSourceId ?? saved.id,
        previewSourceId: prev.previewSourceId ?? saved.id,
      };
    });
  };

  const handleDeleteSource = (id: string) => {
    const target = state.sources.find((s) => s.id === id);
    if (target?.type === 'browser') {
      void window.ledApi.destroyBrowserSource(id);
    } else if (target?.type === 'dshow') {
      void window.ledApi.stopDshowStream(id);
    }

    setState((prev) => {
      if (prev.sources.length <= 1) return prev;
      const nextSources = prev.sources.filter((s) => s.id !== id);
      const fallbackId = nextSources[0]?.id ?? null;
      return {
        ...prev,
        sources: nextSources,
        liveSourceId: prev.liveSourceId === id ? fallbackId : prev.liveSourceId,
        previewSourceId: prev.previewSourceId === id ? fallbackId : prev.previewSourceId,
        selectedSourceId: prev.selectedSourceId === id ? fallbackId : prev.selectedSourceId,
      };
    });
  };

  const handleRefreshSource = (id: string) => {
    const target = state.sources.find((s) => s.id === id);
    if (target?.type === 'browser') {
      void window.ledApi.reloadBrowserSource(id);
      return;
    }
    setRefreshNonceMap((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  };

  const handleInteractBrowser = (source: StudioSource) => {
    if (source.type !== 'browser') return;
    setState((prev) => ({ ...prev, selectedSourceId: source.id }));
    void window.ledApi.openBrowserInteract(
      source.id,
      source.browser?.url ?? 'https://www.youtube.com',
      source.name
    );
  };

  const handleNavigateBrowser = (source: StudioSource, rawUrl: string) => {
    if (source.type !== 'browser') return;
    let nextUrl = rawUrl.trim();
    if (!nextUrl) return;
    if (!/^[a-zA-Z]+:\/\//.test(nextUrl)) {
      nextUrl = `https://${nextUrl}`;
    }
    void window.ledApi.navigateBrowserSource(source.id, nextUrl);
    setState((prev) => ({
      ...prev,
      sources: prev.sources.map((s) =>
        s.id === source.id && s.browser
          ? { ...s, browser: { ...s.browser, url: nextUrl } }
          : s
      ),
    }));
  };

  // Prevent Electron from navigating on accidental file drop anywhere in window
  useEffect(() => {
    const preventNav = (e: DragEvent) => {
      e.preventDefault();
    };
    window.addEventListener('dragover', preventNav);
    window.addEventListener('drop', preventNav);
    return () => {
      window.removeEventListener('dragover', preventNav);
      window.removeEventListener('drop', preventNav);
    };
  }, []);

  const handleDropMediaFiles = useCallback(
    (files: PickedMediaFile[], targetSourceId?: string) => {
      if (files.length === 0) return;

      const makeItems = () =>
        files.map((f, idx) => ({
          id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          path: f.path,
          name: f.name,
          kind: f.kind,
        }));

      setState((prev) => {
        if (targetSourceId) {
          const target = prev.sources.find((s) => s.id === targetSourceId);
          if (target && target.type === 'media' && target.media) {
            const appended = makeItems();
            return {
              ...prev,
              selectedSourceId: target.id,
              sources: prev.sources.map((s) =>
                s.id === target.id && s.media
                  ? {
                      ...s,
                      media: {
                        ...s.media,
                        items: [...s.media.items, ...appended],
                      },
                    }
                  : s
              ),
            };
          }
        }

        const newId = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const newItems = makeItems();
        const newSource: StudioSource = {
          id: newId,
          name:
            files.length === 1
              ? files[0].name
              : `Playlist (${files.length} ไฟล์)`,
          type: 'media',
          muted: false,
          volume: 1,
          media: {
            items: newItems,
            currentIndex: 0,
            loop: true,
            autoAdvance: files.length > 1,
            loopMode: files.length <= 1 ? 'one' : 'all',
            imageDurationSec: 8,
            isPlaying: true,
          },
        };

        return {
          ...prev,
          sources: [...prev.sources, newSource],
          selectedSourceId: newId,
          liveSourceId: prev.liveSourceId ?? newId,
          previewSourceId: prev.previewSourceId ?? newId,
        };
      });
    },
    []
  );

  // Timer handlers
  const handleTimerModeChange = (mode: TimerMode) => {
    setState((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        mode,
        isRunning: false,
        isExpired: false,
        remainingMs: prev.timer.configuredMs,
        endTimestamp: 0,
        elapsedMs: 0,
        startTimestamp: 0,
      },
    }));
  };

  const handleTimerToggleCountUpBlink = (countUpBlink: boolean) => {
    setState((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        countUpBlink,
      },
    }));
  };

  const handleTimerStart = () => {
    setState((prev) => {
      if (prev.timer.isRunning) return prev;
      if ((prev.timer.mode ?? 'countdown') === 'countup') {
        const currentElapsed = Math.max(0, prev.timer.elapsedMs || 0);
        return {
          ...prev,
          timer: {
            ...prev.timer,
            isRunning: true,
            isExpired: false,
            startTimestamp: Date.now() - currentElapsed,
          },
        };
      }
      if (prev.timer.remainingMs <= 0) return prev;
      return {
        ...prev,
        timer: {
          ...prev.timer,
          isRunning: true,
          isExpired: false,
          endTimestamp: Date.now() + prev.timer.remainingMs,
        },
      };
    });
  };

  const handleTimerPause = () => {
    setState((prev) => {
      if (!prev.timer.isRunning) return prev;
      if ((prev.timer.mode ?? 'countdown') === 'countup') {
        const elapsed = Math.max(0, Date.now() - (prev.timer.startTimestamp || Date.now()));
        return {
          ...prev,
          timer: {
            ...prev.timer,
            isRunning: false,
            elapsedMs: elapsed,
          },
        };
      }
      const remaining = Math.max(0, prev.timer.endTimestamp - Date.now());
      return {
        ...prev,
        timer: {
          ...prev.timer,
          isRunning: false,
          remainingMs: remaining,
          isExpired: remaining === 0,
        },
      };
    });
  };

  const handleTimerReset = () => {
    setState((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        isRunning: false,
        isExpired: false,
        remainingMs: prev.timer.configuredMs,
        endTimestamp: 0,
        elapsedMs: 0,
        startTimestamp: 0,
      },
    }));
  };

  const handleTimerAdjust = (deltaMs: number) => {
    setState((prev) => {
      if ((prev.timer.mode ?? 'countdown') === 'countup') {
        if (prev.timer.isRunning) {
          const currentElapsed = Math.max(
            0,
            Date.now() - (prev.timer.startTimestamp || Date.now())
          );
          const nextElapsed = Math.max(0, currentElapsed + deltaMs);
          return {
            ...prev,
            timer: {
              ...prev.timer,
              elapsedMs: nextElapsed,
              startTimestamp: Date.now() - nextElapsed,
            },
          };
        }
        const nextElapsed = Math.max(0, (prev.timer.elapsedMs || 0) + deltaMs);
        return {
          ...prev,
          timer: {
            ...prev.timer,
            elapsedMs: nextElapsed,
          },
        };
      }

      if (prev.timer.isRunning) {
        const nextEnd = prev.timer.endTimestamp + deltaMs;
        const remaining = Math.max(0, nextEnd - Date.now());
        return {
          ...prev,
          timer: {
            ...prev.timer,
            endTimestamp: nextEnd,
            remainingMs: remaining,
            isRunning: remaining > 0,
            isExpired: remaining === 0,
          },
        };
      }
      const remaining = Math.max(0, prev.timer.remainingMs + deltaMs);
      return {
        ...prev,
        timer: {
          ...prev.timer,
          remainingMs: remaining,
          isExpired: remaining === 0 ? prev.timer.isExpired : false,
        },
      };
    });
  };

  const handleTimerSet = useCallback((minutes: number, seconds: number) => {
    const safeMin = Math.max(0, Math.min(999, Math.floor(minutes) || 0));
    const safeSec = Math.max(0, Math.min(59, Math.floor(seconds) || 0));
    const targetMs = (safeMin * 60 + safeSec) * 1000;
    setState((prev) => {
      if ((prev.timer.mode ?? 'countdown') === 'countup') {
        return {
          ...prev,
          timer: {
            ...prev.timer,
            countUpLimitMs: targetMs,
          },
        };
      }
      return {
        ...prev,
        timer: {
          ...prev.timer,
          configuredMs: targetMs,
          remainingMs: targetMs,
          isRunning: false,
          isExpired: false,
          endTimestamp: 0,
        },
      };
    });
  }, []);

  // Subscribe to Mobile Remote Commands
  useEffect(() => {
    const unsub = window.ledApi.onRemoteCommand((cmd: RemoteCommand) => {
      switch (cmd.type) {
        case 'activateSource':
          handleActivateSource(cmd.sourceId);
          break;
        case 'take':
          handleTake();
          break;
        case 'toggleBlackout':
          handleToggleBlackout();
          break;
        case 'toggleFreeze':
          handleToggleFreeze();
          break;
        case 'toggleStudioMode':
          setState((prev) => ({ ...prev, studioMode: !prev.studioMode }));
          break;
        case 'setTransitionType':
          setState((prev) => ({ ...prev, transitionType: cmd.transitionType }));
          break;
        case 'toggleOutput':
          if (outputStatusRef.current.open) {
            void window.ledApi.closeOutput();
          } else {
            void window.ledApi.openOutput(stateRef.current.selectedDisplayId ?? undefined);
          }
          break;
        case 'setMasterVolume': {
          const vol = Math.max(0, Math.min(1, Number(cmd.volume) || 0));
          setState((prev) => ({
            ...prev,
            masterVolume: vol,
            masterMuted: vol === 0,
          }));
          break;
        }
        case 'toggleMasterMute':
          setState((prev) => ({ ...prev, masterMuted: !prev.masterMuted }));
          break;
        case 'mediaTogglePlay':
          setState((prev) => ({
            ...prev,
            sources: prev.sources.map((s) =>
              s.id === cmd.sourceId && s.media
                ? { ...s, media: { ...s.media, isPlaying: !s.media.isPlaying } }
                : s
            ),
          }));
          break;
        case 'mediaPrev':
          setState((prev) => ({
            ...prev,
            sources: prev.sources.map((s) => {
              if (s.id !== cmd.sourceId || !s.media || s.media.items.length === 0) return s;
              const total = s.media.items.length;
              return {
                ...s,
                media: {
                  ...s.media,
                  currentIndex: (s.media.currentIndex - 1 + total) % total,
                  isPlaying: true,
                },
              };
            }),
          }));
          break;
        case 'mediaNext':
          setState((prev) => ({
            ...prev,
            sources: prev.sources.map((s) => {
              if (s.id !== cmd.sourceId || !s.media || s.media.items.length === 0) return s;
              const total = s.media.items.length;
              return {
                ...s,
                media: {
                  ...s.media,
                  currentIndex: (s.media.currentIndex + 1) % total,
                  isPlaying: true,
                },
              };
            }),
          }));
          break;
        case 'mediaCycleLoop':
          setState((prev) => ({
            ...prev,
            sources: prev.sources.map((s) => {
              if (s.id !== cmd.sourceId || !s.media) return s;
              const current = resolveMediaLoopMode(s.media);
              const next =
                s.media.items.length <= 1
                  ? current === 'off'
                    ? 'one'
                    : 'off'
                  : current === 'all'
                  ? 'one'
                  : current === 'one'
                  ? 'off'
                  : 'all';
              return { ...s, media: applyMediaLoopMode(s.media, next) };
            }),
          }));
          break;
        case 'mediaSelectIndex':
          setState((prev) => ({
            ...prev,
            sources: prev.sources.map((s) => {
              if (s.id !== cmd.sourceId || !s.media || s.media.items.length === 0) return s;
              const clamped = Math.max(0, Math.min(s.media.items.length - 1, cmd.index));
              return {
                ...s,
                media: { ...s.media, currentIndex: clamped, isPlaying: true },
              };
            }),
          }));
          break;
        case 'timerStart':
          handleTimerStart();
          break;
        case 'timerPause':
          handleTimerPause();
          break;
        case 'timerReset':
          handleTimerReset();
          break;
        case 'timerAdjust':
          handleTimerAdjust(cmd.deltaMs);
          break;
        case 'timerSetMode':
          handleTimerModeChange(cmd.mode);
          break;
        case 'timerSetTime':
          handleTimerSet(cmd.minutes, cmd.seconds);
          break;
        case 'timerToggleCountUpBlink':
          handleTimerToggleCountUpBlink(cmd.enabled);
          break;
        case 'overlayToggle':
          setState((prev) => ({
            ...prev,
            overlays: {
              ...prev.overlays,
              [cmd.key]: {
                ...prev.overlays[cmd.key],
                enabled: !prev.overlays[cmd.key].enabled,
              },
            },
          }));
          break;
        case 'overlayTickerText':
          setState((prev) => ({
            ...prev,
            overlays: {
              ...prev.overlays,
              ticker: {
                ...prev.overlays.ticker,
                text: cmd.text,
              },
            },
          }));
          break;
        case 'overlayTimerPipScale':
          setState((prev) => ({
            ...prev,
            overlays: {
              ...prev.overlays,
              timerPip: {
                ...prev.overlays.timerPip,
                scale: Math.max(0.5, Math.min(3, Number(cmd.scale) || 1)),
              },
            },
          }));
          break;
      }
    });
    return unsub;
  }, [
    handleActivateSource,
    handleTake,
    handleToggleBlackout,
    handleToggleFreeze,
    handleTimerSet,
  ]);

  const filteredSources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.sources.filter((src) => {
      if (categoryFilter === 'media' && src.type !== 'media') return false;
      if (
        categoryFilter === 'live' &&
        src.type !== 'camera' &&
        src.type !== 'dshow' &&
        src.type !== 'stream' &&
        src.type !== 'desktop'
      )
        return false;
      if (categoryFilter === 'browser' && src.type !== 'browser') return false;
      if (categoryFilter === 'timer' && src.type !== 'timer') return false;
      if (q && !src.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.sources, categoryFilter, searchQuery]);

  const liveSource = state.sources.find((s) => s.id === state.liveSourceId) ?? null;
  const previewSource = state.sources.find((s) => s.id === state.previewSourceId) ?? null;
  const selectedSource =
    state.sources.find((s) => s.id === state.selectedSourceId) ?? liveSource;
  const selectedDisplay =
    displays.find((d) => d.id === state.selectedDisplayId) ?? displays[0] ?? null;
  const timerSource = state.sources.find((s) => s.type === 'timer') ?? null;

  const previewThemeParam = new URLSearchParams(window.location.search).get('previewTheme');
  const activeTheme: ThemeMode =
    previewThemeParam === 'light' || previewThemeParam === 'dark'
      ? previewThemeParam
      : state.theme ?? 'dark';

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme;
  }, [activeTheme]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none">
      <CommandHeader
        categoryFilter={categoryFilter}
        displays={displays}
        selectedDisplayId={state.selectedDisplayId}
        scaling={state.scaling}
        studioMode={state.studioMode}
        theme={activeTheme}
        remoteStatus={remoteStatus}
        updateStatus={updateStatus}
        onSelectCategory={setCategoryFilter}
        onSelectDisplay={(id) => void handleSelectDisplay(id)}
        onRefreshDisplays={() => void handleRefreshDisplays()}
        onChangeScaling={(scaling) => setState((prev) => ({ ...prev, scaling }))}
        onToggleStudioMode={() =>
          setState((prev) => ({ ...prev, studioMode: !prev.studioMode }))
        }
        onChangeTheme={(theme) => setState((prev) => ({ ...prev, theme }))}
        onOpenRemoteModal={() => setRemoteModalOpen(true)}
        onOpenUpdateModal={() => {
          setUpdateModalOpen(true);
          if (updateStatus.phase === 'idle' || updateStatus.phase === 'error') {
            void window.ledApi.checkForUpdates();
          }
        }}
        onOpenAddModal={() => {
          setEditingSource(null);
          setModalOpen(true);
        }}
      />

      {/* Main 12-Col Bento Grid: Left 8 (Monitor + [Sources | Timer/Overlays]) | Right 4 (LED Output + Tall Playlist) */}
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 overflow-y-auto p-3.5 lg:grid-cols-12 lg:overflow-hidden">
        {/* Left 8 Columns */}
        <div className="flex min-h-0 flex-col gap-3.5 lg:col-span-8">
          <div className="shrink-0">
            <MonitorsBar
              studioMode={state.studioMode}
              liveSource={liveSource}
              previewSource={previewSource}
              scaling={state.scaling}
              transitionType={state.transitionType}
              transitionDurationMs={state.transitionDurationMs}
              blackout={state.blackout}
              freeze={state.freeze}
              timer={state.timer}
              overlays={state.overlays}
              refreshNonceMap={refreshNonceMap}
              stageMonitorScale={state.stageMonitorScale ?? 75}
              onChangeStageMonitorScale={(stageMonitorScale) =>
                setState((prev) => ({ ...prev, stageMonitorScale }))
              }
              onChangeTransitionType={(transitionType) =>
                setState((prev) => ({ ...prev, transitionType }))
              }
              onChangeTransitionDuration={(transitionDurationMs) =>
                setState((prev) => ({ ...prev, transitionDurationMs }))
              }
              onTake={handleTake}
              onToggleBlackout={handleToggleBlackout}
              onToggleFreeze={handleToggleFreeze}
              onMediaEnded={handleMediaEnded}
            />
          </div>

          {/* Lower Left Split: Input Sources (7/12) + Divider Column [Timer/Audio/Overlays] (5/12) */}
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-12">
            <div className="flex min-h-0 lg:col-span-7">
              <MultiviewGrid
                sources={filteredSources}
                allSourcesCount={state.sources.length}
                searchQuery={searchQuery}
                onChangeSearch={setSearchQuery}
                liveSourceId={state.liveSourceId}
                previewSourceId={state.previewSourceId}
                selectedSourceId={state.selectedSourceId}
                cardWidthPx={state.sourceCardWidthPx ?? 210}
                onChangeCardWidthPx={(sourceCardWidthPx) =>
                  setState((prev) => ({ ...prev, sourceCardWidthPx }))
                }
                studioMode={state.studioMode}
                scaling={state.scaling}
                timer={state.timer}
                refreshNonceMap={refreshNonceMap}
                onActivateSource={handleActivateSource}
                onSelectSourceForEdit={(source) => {
                  setEditingSource(source);
                  setModalOpen(true);
                }}
                onToggleSourceMute={(id) =>
                  setState((prev) => ({
                    ...prev,
                    sources: prev.sources.map((s) =>
                      s.id === id ? { ...s, muted: !s.muted } : s
                    ),
                  }))
                }
                onToggleSourceLoop={(id) =>
                  setState((prev) => ({
                    ...prev,
                    sources: prev.sources.map((s) => {
                      if (s.id !== id || !s.media) return s;
                      const current = resolveMediaLoopMode(s.media);
                      const next =
                        s.media.items.length <= 1
                          ? current === 'off'
                            ? 'one'
                            : 'off'
                          : current === 'all'
                          ? 'one'
                          : current === 'one'
                          ? 'off'
                          : 'all';
                      return { ...s, media: applyMediaLoopMode(s.media, next) };
                    }),
                  }))
                }
                onDeleteSource={handleDeleteSource}
                onRefreshSource={handleRefreshSource}
                onInteractBrowser={handleInteractBrowser}
                onDropMediaFiles={handleDropMediaFiles}
                onOpenAddModal={() => {
                  setEditingSource(null);
                  setModalOpen(true);
                }}
              />
            </div>

            <div className="flex min-h-0 lg:col-span-5">
              <TimerAudioColumn
                sources={state.sources}
                timer={state.timer}
                overlays={state.overlays}
                timerSourceId={timerSource?.id ?? null}
                masterMuted={state.masterMuted}
                masterVolume={state.masterVolume}
                theme={activeTheme}
                onSwitchLiveToSource={(id) =>
                  setState((prev) => ({ ...prev, liveSourceId: id, selectedSourceId: id }))
                }
                onTimerStart={handleTimerStart}
                onTimerPause={handleTimerPause}
                onTimerReset={handleTimerReset}
                onTimerAdjust={handleTimerAdjust}
                onTimerSet={handleTimerSet}
                onTimerModeChange={handleTimerModeChange}
                onTimerToggleCountUpBlink={handleTimerToggleCountUpBlink}
                onUpdateOverlays={(updater: (prev: OverlayState) => OverlayState) =>
                  setState((prev) => ({ ...prev, overlays: updater(prev.overlays) }))
                }
                onToggleMasterMute={() =>
                  setState((prev) => ({ ...prev, masterMuted: !prev.masterMuted }))
                }
                onChangeMasterVolume={(masterVolume) =>
                  setState((prev) => ({
                    ...prev,
                    masterVolume,
                    masterMuted: masterVolume === 0,
                  }))
                }
              />
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Compact LED Output Strip + Full-Height Playlist / Source Rail */}
        <div className="flex min-h-0 flex-col gap-3 lg:col-span-4">
          <div
            className={`flex shrink-0 items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition duration-150 ease-out ${
              outputStatus.open
                ? 'border-[var(--output-on-border)] bg-[var(--output-on-bg)] text-[var(--output-on-text)]'
                : 'bento-tile'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    outputStatus.open ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]'
                  }`}
                  aria-hidden="true"
                />
                <h2 className="truncate text-xs font-semibold">
                  {outputStatus.open ? 'จอ LED ออนแอร์' : 'จอ LED พร้อมใช้'}
                </h2>
              </div>
              <p className="mt-0.5 truncate pl-4 text-[11px] opacity-75">
                {selectedDisplay
                  ? `${selectedDisplay.label}${selectedDisplay.isPrimary ? ' [จอหลัก]' : ' [Extend]'}`
                  : 'กำลังตรวจหาจอแสดงผล...'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleOutput()}
              className={`bento-focus flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition duration-150 ease-out ${
                outputStatus.open
                  ? 'border border-[var(--output-on-border)] bg-black/15 hover:bg-black/25'
                  : 'bg-[var(--cta-bg)] text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]'
              }`}
            >
              {outputStatus.open ? (
                <>
                  <MonitorOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ปิดจอ LED</span>
                </>
              ) : (
                <>
                  <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>เปิดจอ LED</span>
                </>
              )}
            </button>
          </div>

          <div className="flex min-h-0 flex-1">
            <InspectorPanel
              selectedSource={selectedSource}
              onUpdateSource={handleSaveSource}
              onRefreshSource={handleRefreshSource}
              onInteractBrowser={handleInteractBrowser}
              onNavigateBrowser={handleNavigateBrowser}
              onBrowserBack={(id) => void window.ledApi.goBackBrowserSource(id)}
              onBrowserForward={(id) => void window.ledApi.goForwardBrowserSource(id)}
            />
          </div>
        </div>
      </main>

      {/* Minimal Shortcut Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-header)] px-5 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <div>
          คีย์ลัด: <span className="font-semibold text-[var(--text-primary)]">1–9</span> สลับ Source •{' '}
          <span className="font-semibold text-[var(--text-primary)]">Space</span> TAKE •{' '}
          <span className="font-semibold text-[var(--text-primary)]">B</span> Blackout •{' '}
          <span className="font-semibold text-[var(--text-primary)]">F</span> Freeze
        </div>
        <div>Audio Follows Video • บันทึกอัตโนมัติ</div>
      </footer>

      <AddEditSourceModal
        isOpen={modalOpen}
        editingSource={editingSource}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveSource}
      />

      <RemoteControlModal
        isOpen={remoteModalOpen}
        remoteStatus={remoteStatus}
        onClose={() => setRemoteModalOpen(false)}
        onStartServer={async () => {
          const next = await window.ledApi.startRemoteServer();
          setRemoteStatus(next);
        }}
        onStopServer={async () => {
          const next = await window.ledApi.stopRemoteServer();
          setRemoteStatus(next);
        }}
        onRegeneratePin={async () => {
          const next = await window.ledApi.regenerateRemotePin();
          setRemoteStatus(next);
        }}
        onToggleRequirePin={async (requirePin) => {
          const next = await window.ledApi.setRemoteRequirePin(requirePin);
          setRemoteStatus(next);
        }}
      />

      <UpdateModal
        isOpen={updateModalOpen}
        status={updateStatus}
        onClose={() => setUpdateModalOpen(false)}
        onCheck={() => void window.ledApi.checkForUpdates()}
        onDownload={() => void window.ledApi.downloadUpdate()}
        onCancelDownload={() => void window.ledApi.cancelUpdateDownload()}
        onInstall={() => void window.ledApi.installDownloadedUpdate()}
        onOpenReleases={() => void window.ledApi.openReleasesPage()}
      />
    </div>
  );
};
