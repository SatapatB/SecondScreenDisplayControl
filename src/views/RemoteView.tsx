import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Cable,
  Camera,
  Clock,
  Eye,
  EyeOff,
  Film,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Minus,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  RotateCcw,
  Scissors,
  SkipBack,
  SkipForward,
  Sparkles,
  Tv,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { OutputStatus, RemoteCommand, SourceType, StudioState } from '../types/studio';
import { resolveMediaLoopMode } from '../utils/mediaUrl';
import { computeTimerDisplay } from '../utils/timerMath';

type RemoteTab = 'sources' | 'timer' | 'overlays' | 'audio';

interface RemoteInfoResponse {
  appName: string;
  requirePin: boolean;
  version: string;
}

const TOKEN_STORAGE_KEY = 'led_remote_token';

function sourceIcon(type: SourceType): React.ReactNode {
  switch (type) {
    case 'media':
      return <Film className="h-4 w-4" aria-hidden="true" />;
    case 'camera':
      return <Camera className="h-4 w-4" aria-hidden="true" />;
    case 'dshow':
      return <Cable className="h-4 w-4" aria-hidden="true" />;
    case 'stream':
      return <Radio className="h-4 w-4" aria-hidden="true" />;
    case 'desktop':
      return <Monitor className="h-4 w-4" aria-hidden="true" />;
    case 'browser':
      return <Globe className="h-4 w-4" aria-hidden="true" />;
    case 'timer':
      return <Clock className="h-4 w-4" aria-hidden="true" />;
  }
}

export const RemoteView: React.FC = () => {
  const [info, setInfo] = useState<RemoteInfoResponse | null>(null);
  const [token, setToken] = useState<string>(
    () => window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? ''
  );
  const [needsPin, setNeedsPin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [connected, setConnected] = useState(false);
  const [studioState, setStudioState] = useState<StudioState | null>(null);
  const [outputStatus, setOutputStatus] = useState<OutputStatus>({
    open: false,
    displayId: null,
  });
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const [tab, setTab] = useState<RemoteTab>('sources');
  const [previewEnabled, setPreviewEnabled] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const prevPreviewUrlRef = useRef<string | null>(null);

  const [timerMinInput, setTimerMinInput] = useState(10);
  const [timerSecInput, setTimerSecInput] = useState(0);
  const [tickerDraft, setTickerDraft] = useState('');
  const tickerEditingRef = useRef(false);

  const authenticate = useCallback(async (pin: string) => {
    setAuthBusy(true);
    setPinError('');
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = (await res.json()) as { ok?: boolean; token?: string; error?: string };
      if (!res.ok || !data.ok || !data.token) {
        setPinError(data.error ?? 'รหัส PIN ไม่ถูกต้อง');
        setNeedsPin(true);
        return false;
      }
      window.localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      setToken(data.token);
      setNeedsPin(false);
      setPinInput('');
      return true;
    } catch {
      setPinError('ไม่สามารถเชื่อมต่อกับโน้ตบุ๊กได้');
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  // Load remote server info & verify session
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const res = await fetch('/api/info');
        if (!res.ok) return;
        const nextInfo = (await res.json()) as RemoteInfoResponse;
        if (!active) return;
        setInfo(nextInfo);

        const stored = window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? '';
        if (!nextInfo.requirePin) {
          if (!stored) {
            await authenticate('');
          } else {
            setNeedsPin(false);
          }
          return;
        }

        if (!stored) {
          setNeedsPin(true);
          return;
        }

        const check = await fetch('/api/state', {
          headers: { 'x-remote-token': stored },
        });
        if (!active) return;
        if (check.status === 401) {
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
          setToken('');
          setNeedsPin(true);
        } else if (check.ok) {
          const snapshot = (await check.json()) as {
            state: StudioState | null;
            outputStatus: OutputStatus;
            serverTime: number;
          };
          if (snapshot.state) setStudioState(snapshot.state);
          if (snapshot.outputStatus) setOutputStatus(snapshot.outputStatus);
          if (typeof snapshot.serverTime === 'number') {
            setClockOffsetMs(snapshot.serverTime - Date.now());
          }
          setNeedsPin(false);
        }
      } catch {
        // Retry handled by reconnect / UI
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, [authenticate]);

  // SSE subscription to live Studio state
  useEffect(() => {
    if (needsPin || (info?.requirePin && !token)) return;
    if (!info) return;

    const url = `/api/events?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);

    es.onopen = () => {
      setConnected(true);
    };

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          type?: string;
          state?: StudioState | null;
          outputStatus?: OutputStatus;
          serverTime?: number;
        };
        setConnected(true);
        if (payload.state) setStudioState(payload.state);
        if (payload.outputStatus) setOutputStatus(payload.outputStatus);
        if (typeof payload.serverTime === 'number') {
          setClockOffsetMs(payload.serverTime - Date.now());
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };

    es.addEventListener('auth_reset', () => {
      es.close();
      setConnected(false);
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      setToken('');
      setNeedsPin(true);
    });

    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      es.close();
      setConnected(false);
    };
  }, [info, token, needsPin]);

  // Sequential Live Program Preview fetcher loop (low overhead)
  useEffect(() => {
    if (!previewEnabled || needsPin || !info || (info.requirePin && !token)) {
      if (prevPreviewUrlRef.current) {
        URL.revokeObjectURL(prevPreviewUrlRef.current);
        prevPreviewUrlRef.current = null;
      }
      setPreviewUrl(null);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const pullNextFrame = async () => {
      if (cancelled) return;

      if (!document.hidden) {
        try {
          const res = await fetch(
            `/api/preview.jpg?token=${encodeURIComponent(token)}&t=${Date.now()}`,
            { cache: 'no-store' }
          );
          if (cancelled) return;

          if (res.status === 401) {
            window.localStorage.removeItem(TOKEN_STORAGE_KEY);
            setToken('');
            setNeedsPin(true);
            return;
          }

          if (res.status === 200) {
            const blob = await res.blob();
            if (cancelled) return;
            const nextObjectUrl = URL.createObjectURL(blob);
            if (prevPreviewUrlRef.current) {
              URL.revokeObjectURL(prevPreviewUrlRef.current);
            }
            prevPreviewUrlRef.current = nextObjectUrl;
            setPreviewUrl(nextObjectUrl);
          } else if (res.status === 204) {
            if (prevPreviewUrlRef.current) {
              URL.revokeObjectURL(prevPreviewUrlRef.current);
              prevPreviewUrlRef.current = null;
            }
            setPreviewUrl(null);
          }
        } catch {
          // Wait quietly until next poll cycle
        }
      }

      if (!cancelled) {
        timerId = window.setTimeout(() => {
          void pullNextFrame();
        }, 450);
      }
    };

    void pullNextFrame();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (prevPreviewUrlRef.current) {
        URL.revokeObjectURL(prevPreviewUrlRef.current);
        prevPreviewUrlRef.current = null;
      }
    };
  }, [previewEnabled, needsPin, info, token]);

  // Live timer clock tick on phone
  useEffect(() => {
    setNow(Date.now());
    if (!studioState?.timer.isRunning) return;
    const id = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [
    studioState?.timer.isRunning,
    studioState?.timer.mode,
    studioState?.timer.endTimestamp,
    studioState?.timer.startTimestamp,
  ]);

  // Sync ticker draft when not actively typing
  useEffect(() => {
    if (!tickerEditingRef.current && studioState) {
      setTickerDraft(studioState.overlays.ticker.text);
    }
  }, [studioState?.overlays.ticker.text]);

  // Sync timer min/sec inputs when switching timer mode or configured target
  const activeTimerMode = studioState?.timer.mode === 'countup' ? 'countup' : 'countdown';
  const activeConfigMs = studioState
    ? activeTimerMode === 'countup'
      ? studioState.timer.countUpLimitMs ?? 10 * 60 * 1000
      : studioState.timer.configuredMs
    : 10 * 60 * 1000;

  useEffect(() => {
    setTimerMinInput(Math.floor(activeConfigMs / 60000));
    setTimerSecInput(Math.floor((activeConfigMs % 60000) / 1000));
  }, [activeTimerMode, activeConfigMs]);

  const sendCommand = useCallback(
    async (cmd: RemoteCommand) => {
      try {
        const res = await fetch('/api/command', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-remote-token': token,
          },
          body: JSON.stringify(cmd),
        });
        if (res.status === 401) {
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
          setToken('');
          setNeedsPin(true);
        }
      } catch {
        // SSE connection banner indicates network status
      }
    },
    [token]
  );

  const handleLogout = () => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken('');
    setNeedsPin(true);
  };

  // PIN Lock Screen
  if (needsPin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0b0c0e] px-5 py-8 text-zinc-100">
        <div className="w-full max-w-sm rounded-2xl border border-white/[0.08] bg-[#141519] p-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#1c1e24] text-zinc-100">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-zinc-100">LED Screen Studio</h1>
              <p className="text-xs text-zinc-400">รีโมทควบคุมผ่านมือถือ</p>
            </div>
          </div>

          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void authenticate(pinInput);
            }}
          >
            <div>
              <label
                htmlFor="remote-pin-input"
                className="mb-2 block text-xs font-medium text-zinc-300"
              >
                ใส่รหัส PIN 4 หลักที่แสดงบนหน้าจอโน้ตบุ๊ก
              </label>
              <input
                id="remote-pin-input"
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="bento-focus w-full rounded-xl border border-white/[0.1] bg-[#0b0c0e] py-3.5 text-center text-2xl font-bold tracking-[0.5em] text-white tabular-nums placeholder:tracking-[0.4em] placeholder:text-zinc-600"
              />
            </div>

            {pinError ? (
              <div className="rounded-xl border border-[#c93737]/40 bg-[#c93737]/15 px-3 py-2 text-center text-xs text-red-200">
                {pinError}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={authBusy || pinInput.length < 4}
              className="bento-focus flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] text-sm font-semibold text-[var(--cta-fg)] transition duration-150 ease-out hover:bg-[var(--cta-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{authBusy ? 'กำลังตรวจสอบ...' : 'เข้าสู่รีโมท'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const liveSource =
    studioState?.sources.find((s) => s.id === studioState.liveSourceId) ?? null;
  const timerSource = studioState?.sources.find((s) => s.type === 'timer') ?? null;
  const timerDisplay = studioState
    ? computeTimerDisplay(studioState.timer, now + clockOffsetMs)
    : null;
  const liveMediaLoopMode = liveSource?.media ? resolveMediaLoopMode(liveSource.media) : 'off';

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0c0e] pb-20 text-zinc-100 select-none">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0f1014]/95 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              connected ? 'bg-[var(--accent)]' : 'bg-[#c9881c]'
            }`}
            title={connected ? 'เชื่อมต่อแล้ว' : 'กำลังเชื่อมต่อใหม่...'}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-[#c93737] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                LIVE
              </span>
              <span className="truncate text-sm font-semibold text-zinc-100">
                {liveSource?.name ?? 'กำลังเชื่อมต่อ...'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void sendCommand({ type: 'toggleOutput' })}
            className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition duration-150 ease-out ${
              outputStatus.open
                ? 'border border-[var(--output-on-border)] bg-[var(--output-on-bg)] text-[var(--output-on-text)]'
                : 'bg-[var(--cta-bg)] text-[var(--cta-fg)]'
            }`}
          >
            {outputStatus.open ? (
              <>
                <MonitorOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ปิด LED</span>
              </>
            ) : (
              <>
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                <span>เปิด LED</span>
              </>
            )}
          </button>

          {info?.requirePin ? (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="ล็อกหน้าจอรีโมท"
              className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#141519] text-zinc-300"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 p-3.5">
        {/* Live Program Preview Card */}
        <section className="bento-tile rounded-2xl p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-3.5 w-3.5 text-[#c93737]" aria-hidden="true" />
              <span className="text-xs font-semibold text-zinc-200">ภาพจอ LED สด</span>
              {studioState?.freeze ? (
                <span className="rounded bg-[#c28a22]/25 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                  FROZEN
                </span>
              ) : null}
              {studioState?.blackout ? (
                <span className="rounded bg-[#c93737]/25 px-1.5 py-0.5 text-[10px] font-semibold text-red-200">
                  BLACKOUT
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setPreviewEnabled((v) => !v)}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.08] bg-[#1c1e24] px-2.5 py-1 text-[11px] font-medium text-zinc-300"
            >
              {previewEnabled ? (
                <>
                  <Eye className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                  <span>พรีวิว: เปิด</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3 w-3 text-zinc-500" aria-hidden="true" />
                  <span>พรีวิว: ปิด</span>
                </>
              )}
            </button>
          </div>

          {previewEnabled ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#c93737]/50 bg-black">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="ภาพพรีวิวจอ LED สด"
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center text-xs text-zinc-500">
                  <span>ยังไม่มีภาพพรีวิว</span>
                  <span>กดเปิดจอ LED หรือเปิดหน้าต่างหลักบนโน้ตบุ๊ก</span>
                </div>
              )}
            </div>
          ) : null}

          {/* Emergency & Switch Strip */}
          {studioState ? (
            <div className="mt-2.5 space-y-2">
              {studioState.studioMode ? (
                <button
                  type="button"
                  onClick={() => void sendCommand({ type: 'take' })}
                  className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] text-sm font-semibold text-[var(--cta-fg)] active:scale-[0.99]"
                >
                  <span>TAKE ขึ้นจอ LED</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}

              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => void sendCommand({ type: 'toggleBlackout' })}
                  className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition duration-150 ${
                    studioState.blackout
                      ? 'border-[#c93737] bg-[#c93737] text-white'
                      : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200'
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>จอดำ</span>
                </button>

                <button
                  type="button"
                  onClick={() => void sendCommand({ type: 'toggleFreeze' })}
                  className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition duration-150 ${
                    studioState.freeze
                      ? 'border-[#c28a22] bg-[#c28a22] text-zinc-950'
                      : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200'
                  }`}
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Freeze</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void sendCommand({
                      type: 'setTransitionType',
                      transitionType: studioState.transitionType === 'cut' ? 'fade' : 'cut',
                    })
                  }
                  className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] text-xs font-medium text-zinc-200"
                >
                  {studioState.transitionType === 'cut' ? (
                    <>
                      <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cut</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Fade</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void sendCommand({ type: 'toggleStudioMode' })}
                  className={`flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-medium ${
                    studioState.studioMode
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200'
                  }`}
                >
                  <span>{studioState.studioMode ? 'Studio' : 'Direct'}</span>
                </button>
              </div>
            </div>
          ) : null}
        </section>

        {/* TAB 1: SOURCES & MEDIA PLAYER */}
        {tab === 'sources' && studioState ? (
          <section className="space-y-3">
            {liveSource?.type === 'media' && liveSource.media ? (
              <div className="bento-tile space-y-2.5 rounded-2xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-200">
                    ควบคุม Media ที่ออนแอร์
                  </span>
                  <span className="truncate text-[11px] text-zinc-400">
                    {liveSource.media.items[
                      liveSource.media.currentIndex %
                        Math.max(1, liveSource.media.items.length)
                    ]?.name ?? 'ไม่มีไฟล์'}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void sendCommand({ type: 'mediaPrev', sourceId: liveSource.id })
                    }
                    className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1c1e24] text-zinc-100"
                    aria-label="ไฟล์ก่อนหน้า"
                  >
                    <SkipBack className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void sendCommand({ type: 'mediaTogglePlay', sourceId: liveSource.id })
                    }
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--cta-bg)] text-xs font-semibold text-[var(--cta-fg)]"
                  >
                    {liveSource.media.isPlaying ? (
                      <>
                        <Pause className="h-4 w-4" aria-hidden="true" />
                        <span>หยุด</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" aria-hidden="true" />
                        <span>เล่น</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void sendCommand({ type: 'mediaNext', sourceId: liveSource.id })
                    }
                    className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1c1e24] text-zinc-100"
                    aria-label="ไฟล์ถัดไป"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void sendCommand({ type: 'mediaCycleLoop', sourceId: liveSource.id })
                    }
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-xl border text-xs font-medium ${
                      liveMediaLoopMode !== 'off'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-white/[0.08] bg-[#1c1e24] text-zinc-300'
                    }`}
                  >
                    {liveMediaLoopMode === 'one' ? (
                      <Repeat1 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Repeat className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {liveMediaLoopMode === 'one'
                        ? '1 ไฟล์'
                        : liveMediaLoopMode === 'all'
                        ? 'ทั้งหมด'
                        : 'ไม่วน'}
                    </span>
                  </button>
                </div>

                {liveSource.media.items.length > 1 ? (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                    {liveSource.media.items.map((item, idx) => {
                      const active =
                        idx ===
                        liveSource.media!.currentIndex % liveSource.media!.items.length;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            void sendCommand({
                              type: 'mediaSelectIndex',
                              sourceId: liveSource.id,
                              index: idx,
                            })
                          }
                          className={`flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-white'
                              : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="shrink-0 rounded bg-black/40 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-300">
                              {idx + 1}
                            </span>
                            <span className="truncate">{item.name}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="text-[10px] uppercase text-zinc-400">
                              {item.kind}
                            </span>
                            {active ? (
                              <span className="rounded bg-[var(--cta-bg)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--cta-fg)]">
                                เล่นอยู่
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Sources 2-col Touch Grid */}
            <div className="bento-tile rounded-2xl p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-zinc-300">
                  เลือก Source ({studioState.sources.length})
                </h2>
                <span className="text-[11px] text-zinc-500">
                  {studioState.studioMode ? 'แตะเพื่อเข้า Preview' : 'แตะเพื่อขึ้นจอทันที'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {studioState.sources.map((src, idx) => {
                  const isLive = src.id === studioState.liveSourceId;
                  const isPreview =
                    studioState.studioMode && src.id === studioState.previewSourceId;
                  return (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() =>
                        void sendCommand({ type: 'activateSource', sourceId: src.id })
                      }
                      className={`flex min-h-[68px] cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition duration-150 active:scale-[0.98] ${
                        isLive
                          ? 'border-[#cf3636] bg-[#cf3636]/15'
                          : isPreview
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-white/[0.08] bg-[#1c1e24]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 text-zinc-400">
                          <span className="text-[11px] font-semibold tabular-nums text-zinc-500">
                            {idx + 1}
                          </span>
                          {sourceIcon(src.type)}
                        </span>
                        {isLive ? (
                          <span className="rounded bg-[#cf3636] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            LIVE
                          </span>
                        ) : isPreview ? (
                          <span className="rounded bg-[var(--cta-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cta-fg)]">
                            PVW
                          </span>
                        ) : null}
                      </div>
                      <span className="mt-2 truncate text-xs font-semibold text-zinc-100">
                        {src.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {/* TAB 2: TIMER */}
        {tab === 'timer' && studioState && timerDisplay ? (
          <section className="bento-tile space-y-4 rounded-2xl p-4">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 rounded-xl border border-white/[0.07] bg-[#0f1014] p-1">
              <button
                type="button"
                onClick={() => void sendCommand({ type: 'timerSetMode', mode: 'countdown' })}
                className={`min-h-[40px] cursor-pointer rounded-lg text-xs font-semibold ${
                  activeTimerMode === 'countdown'
                    ? 'bg-[#252830] text-white'
                    : 'text-zinc-400'
                }`}
              >
                นับถอยหลัง
              </button>
              <button
                type="button"
                onClick={() => void sendCommand({ type: 'timerSetMode', mode: 'countup' })}
                className={`min-h-[40px] cursor-pointer rounded-lg text-xs font-semibold ${
                  activeTimerMode === 'countup'
                    ? 'bg-[#252830] text-white'
                    : 'text-zinc-400'
                }`}
              >
                นับขึ้น 00:00
              </button>
            </div>

            {/* Big Readout */}
            <div className="rounded-2xl border border-white/[0.07] bg-[#0f1014] py-5 text-center">
              <div className="text-xs text-zinc-400">{timerDisplay.statusLabel}</div>
              <div
                className={`mt-1 text-5xl font-bold tracking-tight tabular-nums ${
                  timerDisplay.blink ? 'led-blink' : ''
                }`}
                style={{ color: timerDisplay.color }}
              >
                {timerDisplay.text}
              </div>
            </div>

            {/* Main Controls */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!studioState.timer.isRunning && !timerDisplay.canStart}
                onClick={() =>
                  void sendCommand({
                    type: studioState.timer.isRunning ? 'timerPause' : 'timerStart',
                  })
                }
                className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] text-sm font-semibold text-[var(--cta-fg)] disabled:opacity-40"
              >
                {studioState.timer.isRunning ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    <span>หยุด</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>เริ่มจับเวลา</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void sendCommand({ type: 'timerReset' })}
                className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-[#1c1e24] text-sm font-semibold text-zinc-100"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>รีเซ็ต</span>
              </button>
            </div>

            {/* Adjust Chips */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: '-1 น.', delta: -60000 },
                { label: '-10 วิ', delta: -10000 },
                { label: '+10 วิ', delta: 10000 },
                { label: '+1 น.', delta: 60000 },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    void sendCommand({ type: 'timerAdjust', deltaMs: item.delta })
                  }
                  className="min-h-[40px] cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] text-xs font-medium text-zinc-200"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Presets + Custom Time */}
            <div className="space-y-2 border-t border-white/[0.07] pt-3">
              <div className="text-xs font-medium text-zinc-300">
                {activeTimerMode === 'countup'
                  ? 'เตือนสีแดงเมื่อนับถึง (นาที : วินาที)'
                  : 'ตั้งเวลานับถอยหลัง (นาที : วินาที)'}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[5, 10, 15, 30].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      void sendCommand({ type: 'timerSetTime', minutes: m, seconds: 0 })
                    }
                    className="min-h-[38px] cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] text-xs font-medium text-zinc-200"
                  >
                    {m} น.
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={timerMinInput}
                  onChange={(e) => setTimerMinInput(Number(e.target.value) || 0)}
                  aria-label="นาที"
                  className="min-h-[42px] w-20 rounded-xl border border-white/[0.08] bg-[#0f1014] px-2 text-center text-sm font-semibold tabular-nums text-white"
                />
                <span className="font-bold text-zinc-400">:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={timerSecInput}
                  onChange={(e) => setTimerSecInput(Number(e.target.value) || 0)}
                  aria-label="วินาที"
                  className="min-h-[42px] w-20 rounded-xl border border-white/[0.08] bg-[#0f1014] px-2 text-center text-sm font-semibold tabular-nums text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    void sendCommand({
                      type: 'timerSetTime',
                      minutes: timerMinInput,
                      seconds: timerSecInput,
                    })
                  }
                  className="min-h-[42px] flex-1 cursor-pointer rounded-xl bg-[#252830] text-xs font-semibold text-white"
                >
                  ตั้งเวลา
                </button>
              </div>
            </div>

            {/* PiP + Fullscreen Quick Toggles */}
            <div className="grid grid-cols-2 gap-2 border-t border-white/[0.07] pt-3">
              <button
                type="button"
                onClick={() => void sendCommand({ type: 'overlayToggle', key: 'timerPip' })}
                className={`min-h-[42px] cursor-pointer rounded-xl border text-xs font-semibold ${
                  studioState.overlays.timerPip.enabled
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-white/[0.08] bg-[#1c1e24] text-zinc-300'
                }`}
              >
                มุมจอ (PiP): {studioState.overlays.timerPip.enabled ? 'เปิด' : 'ปิด'}
              </button>
              {timerSource ? (
                <button
                  type="button"
                  onClick={() =>
                    void sendCommand({ type: 'activateSource', sourceId: timerSource.id })
                  }
                  className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#1c1e24] text-xs font-semibold text-zinc-200"
                >
                  <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ส่ง Timer เต็มจอ</span>
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* TAB 3: OVERLAYS */}
        {tab === 'overlays' && studioState ? (
          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'logo',
                    label: 'โลโก้มุมจอ',
                    enabled: studioState.overlays.logo.enabled,
                    icon: <ImageIcon className="h-4 w-4" aria-hidden="true" />,
                  },
                  {
                    key: 'clock',
                    label: 'นาฬิกามุมจอ',
                    enabled: studioState.overlays.clock.enabled,
                    icon: <Clock className="h-4 w-4" aria-hidden="true" />,
                  },
                  {
                    key: 'timerPip',
                    label: 'Timer มุมจอ',
                    enabled: studioState.overlays.timerPip.enabled,
                    icon: <Clock className="h-4 w-4" aria-hidden="true" />,
                  },
                  {
                    key: 'ticker',
                    label: 'ป้ายตัววิ่ง',
                    enabled: studioState.overlays.ticker.enabled,
                    icon: <Type className="h-4 w-4" aria-hidden="true" />,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    void sendCommand({ type: 'overlayToggle', key: item.key })
                  }
                  className={`flex min-h-[64px] cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left ${
                    item.enabled
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
                      : 'border-white/[0.08] bg-[#141519] text-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    {item.icon}
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.enabled
                          ? 'bg-[var(--cta-bg)] text-[var(--cta-fg)]'
                          : 'bg-[#252830] text-zinc-400'
                      }`}
                    >
                      {item.enabled ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <span className="mt-2 text-xs font-semibold">{item.label}</span>
                </button>
              ))}
            </div>

            {/* Timer PiP Scale Control */}
            <div className="bento-tile flex items-center justify-between rounded-2xl p-3.5">
              <div>
                <div className="text-xs font-semibold text-zinc-200">ขนาด Timer มุมจอ</div>
                <div className="text-[11px] tabular-nums text-zinc-400">
                  {Math.round((studioState.overlays.timerPip.scale ?? 1) * 100)}%
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void sendCommand({
                      type: 'overlayTimerPipScale',
                      scale: Math.max(
                        0.5,
                        Number(((studioState.overlays.timerPip.scale ?? 1) - 0.15).toFixed(2))
                      ),
                    })
                  }
                  aria-label="ลดขนาด Timer มุมจอ"
                  className="flex min-h-[40px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1c1e24] text-zinc-200"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void sendCommand({
                      type: 'overlayTimerPipScale',
                      scale: Math.min(
                        3,
                        Number(((studioState.overlays.timerPip.scale ?? 1) + 0.15).toFixed(2))
                      ),
                    })
                  }
                  aria-label="เพิ่มขนาด Timer มุมจอ"
                  className="flex min-h-[40px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#1c1e24] text-zinc-200"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Live Ticker Editor */}
            <div className="bento-tile space-y-2.5 rounded-2xl p-3.5">
              <label
                htmlFor="remote-ticker-input"
                className="block text-xs font-semibold text-zinc-200"
              >
                ข้อความตัววิ่ง / แบนเนอร์
              </label>
              <textarea
                id="remote-ticker-input"
                rows={2}
                value={tickerDraft}
                onFocus={() => {
                  tickerEditingRef.current = true;
                }}
                onBlur={() => {
                  tickerEditingRef.current = false;
                }}
                onChange={(e) => setTickerDraft(e.target.value)}
                className="bento-focus w-full rounded-xl border border-white/[0.08] bg-[#0f1014] p-2.5 text-sm text-white"
              />
              <button
                type="button"
                onClick={() => {
                  tickerEditingRef.current = false;
                  void sendCommand({ type: 'overlayTickerText', text: tickerDraft });
                }}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl bg-[var(--cta-bg)] text-xs font-semibold text-[var(--cta-fg)]"
              >
                ส่งข้อความขึ้นจอ
              </button>
            </div>
          </section>
        ) : null}

        {/* TAB 4: AUDIO & DISPLAY */}
        {tab === 'audio' && studioState ? (
          <section className="space-y-3">
            <div className="bento-tile space-y-4 rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-zinc-300">ระดับเสียงหลัก</div>
                  <div className="text-2xl font-bold tabular-nums text-white">
                    {studioState.masterMuted
                      ? 'ปิดเสียง'
                      : `${Math.round(studioState.masterVolume * 100)}%`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void sendCommand({ type: 'toggleMasterMute' })}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-4 text-xs font-semibold ${
                    studioState.masterMuted
                      ? 'border-[#c93737] bg-[#c93737] text-white'
                      : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200'
                  }`}
                >
                  {studioState.masterMuted ? (
                    <>
                      <VolumeX className="h-4 w-4" aria-hidden="true" />
                      <span>เปิดเสียง</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>ปิดเสียงหลัก</span>
                    </>
                  )}
                </button>
              </div>

              <input
                type="range"
                aria-label="ระดับเสียงหลัก"
                min={0}
                max={1}
                step={0.02}
                value={studioState.masterMuted ? 0 : studioState.masterVolume}
                onChange={(e) =>
                  void sendCommand({
                    type: 'setMasterVolume',
                    volume: Number(e.target.value),
                  })
                }
                className="h-3 w-full cursor-pointer accent-[var(--accent)]"
              />
            </div>

            <div className="bento-tile space-y-2.5 rounded-2xl p-4">
              <div className="text-xs font-semibold text-zinc-300">จอแสดงผล LED</div>
              <button
                type="button"
                onClick={() => void sendCommand({ type: 'toggleOutput' })}
                className={`flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold ${
                  outputStatus.open
                    ? 'border border-[var(--output-on-border)] bg-[var(--output-on-bg)] text-[var(--output-on-text)]'
                    : 'bg-[var(--cta-bg)] text-[var(--cta-fg)]'
                }`}
              >
                {outputStatus.open ? (
                  <>
                    <MonitorOff className="h-4 w-4" aria-hidden="true" />
                    <span>ปิดจอ LED</span>
                  </>
                ) : (
                  <>
                    <Monitor className="h-4 w-4" aria-hidden="true" />
                    <span>เปิดจอ LED เต็มจอ</span>
                  </>
                )}
              </button>

              {info?.requirePin ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-[#1c1e24] text-xs font-medium text-zinc-300"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>ออกจากระบบ (ล็อก PIN)</span>
                </button>
              ) : null}
            </div>
          </section>
        ) : null}
      </main>

      {/* Bottom Tab Navigation Bar */}
      <nav
        aria-label="เมนูรีโมท"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-white/[0.08] bg-[#0f1014]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        {(
          [
            { id: 'sources', label: 'Sources', icon: <Tv className="h-4 w-4" /> },
            { id: 'timer', label: 'Timer', icon: <Clock className="h-4 w-4" /> },
            { id: 'overlays', label: 'Overlays', icon: <Layers className="h-4 w-4" /> },
            { id: 'audio', label: 'เสียง/จอ', icon: <Volume2 className="h-4 w-4" /> },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-medium transition duration-150 ${
                active ? 'text-[var(--accent)]' : 'text-zinc-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
