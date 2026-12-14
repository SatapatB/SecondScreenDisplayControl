import React, { useEffect, useState } from 'react';
import {
  Clock,
  FolderOpen,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  CornerPosition,
  OverlayState,
  StudioSource,
  ThemeMode,
  TimerMode,
  TimerState,
} from '../../types/studio';
import { computeTimerDisplay, formatMmSs } from '../../utils/timerMath';

type SubTab = 'overlays' | 'timer';

interface TimerAudioColumnProps {
  sources: StudioSource[];
  timer: TimerState;
  overlays: OverlayState;
  timerSourceId: string | null;
  masterMuted: boolean;
  masterVolume: number;
  theme: ThemeMode;
  onSwitchLiveToSource: (id: string) => void;
  onTimerStart: () => void;
  onTimerPause: () => void;
  onTimerReset: () => void;
  onTimerAdjust: (deltaMs: number) => void;
  onTimerSet: (minutes: number, seconds: number) => void;
  onTimerModeChange: (mode: TimerMode) => void;
  onTimerToggleCountUpBlink: (enabled: boolean) => void;
  onUpdateOverlays: (updater: (prev: OverlayState) => OverlayState) => void;
  onToggleMasterMute: () => void;
  onChangeMasterVolume: (vol: number) => void;
}

const CORNERS: { value: CornerPosition; label: string }[] = [
  { value: 'top-left', label: 'บนซ้าย' },
  { value: 'top-right', label: 'บนขวา' },
  { value: 'bottom-left', label: 'ล่างซ้าย' },
  { value: 'bottom-right', label: 'ล่างขวา' },
];

export const TimerAudioColumn: React.FC<TimerAudioColumnProps> = ({
  sources,
  timer,
  overlays,
  timerSourceId,
  masterMuted,
  masterVolume,
  theme,
  onSwitchLiveToSource,
  onTimerStart,
  onTimerPause,
  onTimerReset,
  onTimerAdjust,
  onTimerSet,
  onTimerModeChange,
  onTimerToggleCountUpBlink,
  onUpdateOverlays,
  onToggleMasterMute,
  onChangeMasterVolume,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('overlays');
  const timerMode: TimerMode = timer.mode === 'countup' ? 'countup' : 'countdown';
  const activeTimeConfigMs =
    timerMode === 'countup' ? timer.countUpLimitMs ?? 10 * 60 * 1000 : timer.configuredMs;

  const [minInput, setMinInput] = useState(() => Math.floor(activeTimeConfigMs / 60000));
  const [secInput, setSecInput] = useState(() =>
    Math.floor((activeTimeConfigMs % 60000) / 1000)
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setMinInput(Math.floor(activeTimeConfigMs / 60000));
    setSecInput(Math.floor((activeTimeConfigMs % 60000) / 1000));
  }, [timerMode, activeTimeConfigMs]);

  useEffect(() => {
    setNow(Date.now());
    if (!timer.isRunning) return;
    const id = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [
    timer.mode,
    timer.isRunning,
    timer.endTimestamp,
    timer.remainingMs,
    timer.startTimestamp,
    timer.elapsedMs,
    timer.countUpLimitMs,
    timer.countUpBlink,
  ]);

  const timerDisplay = computeTimerDisplay(timer, now);
  const timerSource = sources.find((s) => s.type === 'timer') ?? null;
  const displayPercent = masterMuted ? 0 : Math.round(masterVolume * 100);

  // Ensure readable clock color on Light Mode surface while preserving stage warning colors
  const controlClockColor =
    timerDisplay.color === '#ffffff'
      ? 'var(--text-primary)'
      : timerDisplay.color === '#facc15' && theme === 'light'
      ? '#b45309'
      : timerDisplay.color;

  const handlePickLogo = async () => {
    const filePath = await window.ledApi.pickImageFile();
    if (!filePath) return;
    onUpdateOverlays((prev) => ({
      ...prev,
      logo: { ...prev.logo, path: filePath, enabled: true },
    }));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      {/* Top Compact Tile: Live Timer + Mixer-Style Master Audio */}
      <div className="bento-tile flex shrink-0 items-center justify-between gap-2.5 rounded-2xl px-3 py-2.5">
        {/* Live Timer Readout + Inline Transport */}
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">Timer</span>
              <span className="truncate text-[10px] text-[var(--text-muted)]">
                {timerDisplay.statusLabel}
              </span>
            </div>
            <div
              className={`text-xl font-semibold leading-tight tabular-nums tracking-tight ${
                timerDisplay.blink ? 'led-blink' : ''
              }`}
              style={{ color: controlClockColor }}
            >
              {timerDisplay.text}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={timer.isRunning ? onTimerPause : onTimerStart}
              disabled={!timer.isRunning && !timerDisplay.canStart}
              aria-label={timer.isRunning ? 'หยุดตัวจับเวลาชั่วคราว' : 'เริ่มจับเวลา'}
              className="bento-focus flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-control-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {timer.isRunning ? (
                <>
                  <Pause className="h-3 w-3" aria-hidden="true" />
                  <span>หยุด</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" aria-hidden="true" />
                  <span>เริ่ม</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onTimerReset}
              aria-label="รีเซ็ตเวลา"
              title="รีเซ็ตเวลา"
              className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {timerSourceId ? (
              <button
                type="button"
                onClick={() => onSwitchLiveToSource(timerSourceId)}
                aria-label="ส่ง Timer เต็มจอ LED"
                title="ส่ง Timer เต็มจอ LED"
                className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
              >
                <Tv className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Compact Mixer-Style Master Audio Fader */}
        <div className="flex w-[124px] shrink-0 flex-col gap-1.5 border-l border-[var(--border-subtle)] pl-2.5">
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              aria-pressed={masterMuted}
              aria-label={masterMuted ? 'เปิดเสียงหลัก' : 'ปิดเสียงหลัก'}
              title={masterMuted ? 'เปิดเสียงหลัก' : 'ปิดเสียงหลัก'}
              onClick={onToggleMasterMute}
              className={`bento-focus flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition ${
                masterMuted
                  ? 'bg-[#cf3636]/20 text-[#cf3636]'
                  : 'bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {masterMuted ? (
                <VolumeX className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3 w-3" aria-hidden="true" />
              )}
              <span>เสียง</span>
            </button>
            <span
              className={`text-[11px] font-semibold tabular-nums ${
                masterMuted ? 'text-[#cf3636]' : 'text-[var(--text-primary)]'
              }`}
            >
              {masterMuted ? 'Mute' : `${displayPercent}%`}
            </span>
          </div>

          <input
            type="range"
            aria-label="ระดับเสียงหลัก"
            min={0}
            max={1}
            step={0.02}
            value={masterMuted ? 0 : masterVolume}
            onChange={(e) => onChangeMasterVolume(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, ${
                masterMuted ? '#cf3636' : 'var(--accent)'
              } ${displayPercent}%, var(--fader-track) ${displayPercent}%)`,
            }}
            className="mixer-fader bento-focus w-full cursor-pointer"
          />
        </div>
      </div>

      {/* Bottom Flex-1 Tile: Overlays & Timer Config Panel (Dividing Input Sources and Playlist) */}
      <div className="bento-tile flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
        <div className="shrink-0 border-b border-[var(--border-subtle)] px-3 py-2">
          <div
            role="tablist"
            aria-label="แผง Overlay และตั้งค่า Timer"
            className="grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'overlays'}
              onClick={() => setSubTab('overlays')}
              className={`bento-focus flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition duration-150 ease-out ${
                subTab === 'overlays'
                  ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Overlays</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'timer'}
              onClick={() => setSubTab('timer')}
              className={`bento-focus flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition duration-150 ease-out ${
                subTab === 'timer'
                  ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ตั้งค่า Timer</span>
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-3.5">
          {subTab === 'timer' ? (
            <div className="divide-y divide-[var(--border-subtle)]">
              <div className="space-y-2.5 py-3">
                <div
                  role="group"
                  aria-label="รูปแบบการจับเวลา"
                  className="grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={timerMode === 'countdown'}
                    onClick={() => onTimerModeChange('countdown')}
                    className={`bento-focus cursor-pointer rounded-lg py-1 text-[11px] font-medium transition ${
                      timerMode === 'countdown'
                        ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    นับถอยหลัง
                  </button>
                  <button
                    type="button"
                    aria-pressed={timerMode === 'countup'}
                    onClick={() => onTimerModeChange('countup')}
                    className={`bento-focus cursor-pointer rounded-lg py-1 text-[11px] font-medium transition ${
                      timerMode === 'countup'
                        ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    เริ่ม 00:00 (เดินหน้า)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {timerSource ? (
                    <button
                      type="button"
                      onClick={() => onSwitchLiveToSource(timerSource.id)}
                      className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#cf3636]/40 bg-[#cf3636]/12 py-1.5 text-[11px] font-medium text-[#cf3636] transition hover:bg-[#cf3636]/20"
                    >
                      <Tv className="h-3 w-3" aria-hidden="true" />
                      <span>ส่ง Timer เต็มจอ</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-pressed={overlays.timerPip.enabled}
                    onClick={() =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        timerPip: {
                          ...prev.timerPip,
                          enabled: !prev.timerPip.enabled,
                        },
                      }))
                    }
                    className={`bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-medium transition ${
                      overlays.timerPip.enabled
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
                    }`}
                  >
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {overlays.timerPip.enabled ? 'ซ่อน Timer มุมจอ' : 'แสดง Timer มุมจอ'}
                    </span>
                  </button>
                </div>

                {timerMode === 'countup' ? (
                  <div className="text-center text-[11px] text-[var(--text-secondary)]">
                    แดงเมื่อเกิน {formatMmSs(timer.countUpLimitMs ?? 10 * 60 * 1000)}
                  </div>
                ) : null}
              </div>

              <div className="space-y-2 py-3">
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: '-1m', delta: -60000 },
                    { label: '+1m', delta: 60000 },
                    { label: '-10s', delta: -10000 },
                    { label: '+10s', delta: 10000 },
                  ].map((adj) => (
                    <button
                      key={adj.label}
                      type="button"
                      onClick={() => onTimerAdjust(adj.delta)}
                      className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-1.5 text-[11px] font-medium tabular-nums text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
                    >
                      {adj.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 py-3">
                <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                  {timerMode === 'countup' ? 'เตือนสีแดงเมื่อเกิน & Preset' : 'ตั้งเวลา & Preset'}
                </div>
                <div className="flex items-end gap-1.5">
                  <div className="flex-1">
                    <label
                      htmlFor="mid-timer-min"
                      className="mb-0.5 block text-[10px] text-[var(--text-muted)]"
                    >
                      นาที
                    </label>
                    <input
                      id="mid-timer-min"
                      type="number"
                      min={0}
                      max={999}
                      value={minInput}
                      onChange={(e) => setMinInput(Number(e.target.value) || 0)}
                      className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1.5 text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="flex-1">
                    <label
                      htmlFor="mid-timer-sec"
                      className="mb-0.5 block text-[10px] text-[var(--text-muted)]"
                    >
                      วินาที
                    </label>
                    <input
                      id="mid-timer-sec"
                      type="number"
                      min={0}
                      max={59}
                      value={secInput}
                      onChange={(e) => setSecInput(Number(e.target.value) || 0)}
                      className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1.5 text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onTimerSet(minInput, secInput)}
                    className="bento-focus cursor-pointer rounded-xl bg-[var(--cta-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
                  >
                    {timerMode === 'countup' ? 'ตั้งค่า' : 'ตั้งเวลา'}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[5, 10, 15, 30].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMinInput(m);
                        setSecInput(0);
                        onTimerSet(m, 0);
                      }}
                      className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
                    >
                      {m} น.
                    </button>
                  ))}
                </div>
                {timerMode === 'countup' ? (
                  <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={Boolean(timer.countUpBlink)}
                      onChange={(e) => onTimerToggleCountUpBlink(e.target.checked)}
                      className="bento-focus h-3.5 w-3.5 cursor-pointer accent-[#cf3636]"
                    />
                    <span>กะพริบเตือนเมื่อเกินเวลาที่กำหนด</span>
                  </label>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {/* Timer PiP */}
              <div className="space-y-2 py-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="ov-pip"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Timer มุมจอ (ซ้อนทับ)
                  </label>
                  <input
                    id="ov-pip"
                    type="checkbox"
                    checked={overlays.timerPip.enabled}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        timerPip: { ...prev.timerPip, enabled: e.target.checked },
                      }))
                    }
                    className="bento-focus h-4 w-4 cursor-pointer accent-[var(--accent)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <select
                    aria-label="ตำแหน่ง Timer มุมจอ"
                    value={overlays.timerPip.position}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        timerPip: {
                          ...prev.timerPip,
                          position: e.target.value as CornerPosition,
                        },
                      }))
                    }
                    className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    {CORNERS.map((c) => (
                      <option key={c.value} value={c.value} className="bg-[var(--bg-dropdown)]">
                        มุม: {c.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between gap-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-1.5 py-1">
                    <button
                      type="button"
                      aria-label="ลดขนาด Timer มุมจอ"
                      title="ลดขนาด"
                      onClick={() =>
                        onUpdateOverlays((prev) => ({
                          ...prev,
                          timerPip: {
                            ...prev.timerPip,
                            scale:
                              Math.round(Math.max(0.5, prev.timerPip.scale - 0.2) * 10) / 10,
                          },
                        }))
                      }
                      className="bento-focus cursor-pointer rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <span className="text-[11px] font-medium tabular-nums text-[var(--text-primary)]">
                      {Math.round(overlays.timerPip.scale * 100)}%
                    </span>
                    <button
                      type="button"
                      aria-label="ขยายขนาด Timer มุมจอ"
                      title="ขยายขนาด"
                      onClick={() =>
                        onUpdateOverlays((prev) => ({
                          ...prev,
                          timerPip: {
                            ...prev.timerPip,
                            scale:
                              Math.round(Math.min(3, prev.timerPip.scale + 0.2) * 10) / 10,
                          },
                        }))
                      }
                      className="bento-focus cursor-pointer rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="ขนาด Timer มุมจอ"
                  min={0.5}
                  max={3}
                  step={0.1}
                  value={overlays.timerPip.scale}
                  onChange={(e) =>
                    onUpdateOverlays((prev) => ({
                      ...prev,
                      timerPip: { ...prev.timerPip, scale: Number(e.target.value) },
                    }))
                  }
                  className="bento-focus h-1.5 w-full cursor-pointer accent-[var(--accent)]"
                />
              </div>

              {/* Clock */}
              <div className="space-y-2 py-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="ov-clock"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    นาฬิกามุมจอ (Clock)
                  </label>
                  <input
                    id="ov-clock"
                    type="checkbox"
                    checked={overlays.clock.enabled}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        clock: { ...prev.clock, enabled: e.target.checked },
                      }))
                    }
                    className="bento-focus h-4 w-4 cursor-pointer accent-[var(--accent)]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <select
                    aria-label="ตำแหน่งนาฬิกา"
                    value={overlays.clock.position}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        clock: {
                          ...prev.clock,
                          position: e.target.value as CornerPosition,
                        },
                      }))
                    }
                    className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    {CORNERS.map((c) => (
                      <option key={c.value} value={c.value} className="bg-[var(--bg-dropdown)]">
                        มุม: {c.label}
                      </option>
                    ))}
                  </select>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={overlays.clock.showSeconds}
                      onChange={(e) =>
                        onUpdateOverlays((prev) => ({
                          ...prev,
                          clock: { ...prev.clock, showSeconds: e.target.checked },
                        }))
                      }
                      className="bento-focus cursor-pointer accent-[var(--accent)]"
                    />
                    <span>แสดงวินาที</span>
                  </label>
                </div>
              </div>

              {/* Logo */}
              <div className="space-y-2 py-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="ov-logo"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    โลโก้มุมจอ (Logo)
                  </label>
                  <input
                    id="ov-logo"
                    type="checkbox"
                    checked={overlays.logo.enabled}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        logo: { ...prev.logo, enabled: e.target.checked },
                      }))
                    }
                    className="bento-focus h-4 w-4 cursor-pointer accent-[var(--accent)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handlePickLogo()}
                  className="bento-focus flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {overlays.logo.path ? 'เปลี่ยนไฟล์โลโก้' : 'เลือกไฟล์โลโก้ (รูป / วิดีโอ)'}
                  </span>
                </button>
                {overlays.logo.path ? (
                  <div
                    className="truncate text-[10px] text-[var(--text-muted)]"
                    title={overlays.logo.path}
                  >
                    ไฟล์: {overlays.logo.path.split(/[\\/]/).pop()}
                  </div>
                ) : null}
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <select
                    aria-label="ตำแหน่งโลโก้"
                    value={overlays.logo.position}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        logo: { ...prev.logo, position: e.target.value as CornerPosition },
                      }))
                    }
                    className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    {CORNERS.map((c) => (
                      <option key={c.value} value={c.value} className="bg-[var(--bg-dropdown)]">
                        มุม: {c.label}
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                    <span>กว้าง</span>
                    <input
                      type="number"
                      aria-label="ความกว้างโลโก้ (px)"
                      min={40}
                      max={800}
                      value={overlays.logo.widthPx}
                      onChange={(e) =>
                        onUpdateOverlays((prev) => ({
                          ...prev,
                          logo: {
                            ...prev.logo,
                            widthPx: Math.max(40, Number(e.target.value) || 140),
                          },
                        }))
                      }
                      className="bento-focus w-14 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-1 py-0.5 text-center text-[var(--text-primary)]"
                    />
                    <span>px</span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>โปร่งใส ({Math.round(overlays.logo.opacity * 100)}%)</span>
                  <input
                    type="range"
                    aria-label="ความโปร่งใสโลโก้"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={overlays.logo.opacity}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        logo: { ...prev.logo, opacity: Number(e.target.value) },
                      }))
                    }
                    className="bento-focus w-28 cursor-pointer accent-[var(--accent)]"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={Boolean(overlays.logo.blendScreen)}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        logo: { ...prev.logo, blendScreen: e.target.checked },
                      }))
                    }
                    className="bento-focus h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
                  />
                  <span>ตัดพื้นหลังดำ (Screen Blend สำหรับวิดีโอ)</span>
                </label>
              </div>

              {/* Ticker */}
              <div className="space-y-2 py-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="ov-ticker"
                    className="text-xs font-semibold text-[var(--text-primary)]"
                  >
                    ข้อความวิ่ง / ป้ายประกาศ
                  </label>
                  <input
                    id="ov-ticker"
                    type="checkbox"
                    checked={overlays.ticker.enabled}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        ticker: { ...prev.ticker, enabled: e.target.checked },
                      }))
                    }
                    className="bento-focus h-4 w-4 cursor-pointer accent-[var(--accent)]"
                  />
                </div>
                <textarea
                  rows={2}
                  aria-label="ข้อความวิ่ง"
                  value={overlays.ticker.text}
                  onChange={(e) =>
                    onUpdateOverlays((prev) => ({
                      ...prev,
                      ticker: { ...prev.ticker, text: e.target.value },
                    }))
                  }
                  className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] p-2 text-[11px] text-[var(--text-primary)]"
                  placeholder="พิมพ์ข้อความวิ่งหรือป้ายประกาศ..."
                />
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <select
                    aria-label="ตำแหน่งข้อความวิ่ง"
                    value={overlays.ticker.position}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        ticker: {
                          ...prev.ticker,
                          position: e.target.value as 'top' | 'bottom',
                        },
                      }))
                    }
                    className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    <option value="bottom" className="bg-[var(--bg-dropdown)]">
                      ตำแหน่ง: ด้านล่าง
                    </option>
                    <option value="top" className="bg-[var(--bg-dropdown)]">
                      ตำแหน่ง: ด้านบน
                    </option>
                  </select>
                  <select
                    aria-label="รูปแบบข้อความวิ่ง"
                    value={overlays.ticker.mode}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        ticker: {
                          ...prev.ticker,
                          mode: e.target.value as 'scroll' | 'static',
                        },
                      }))
                    }
                    className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    <option value="scroll" className="bg-[var(--bg-dropdown)]">
                      วิ่งเลื่อน (Ticker)
                    </option>
                    <option value="static" className="bg-[var(--bg-dropdown)]">
                      ป้ายนิ่งกลางจอ
                    </option>
                  </select>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span>ความเร็ว ({overlays.ticker.speedSec}s)</span>
                  <input
                    type="range"
                    aria-label="ความเร็วข้อความวิ่ง"
                    min={6}
                    max={40}
                    value={overlays.ticker.speedSec}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        ticker: { ...prev.ticker, speedSec: Number(e.target.value) },
                      }))
                    }
                    className="bento-focus w-28 cursor-pointer accent-[var(--accent)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
