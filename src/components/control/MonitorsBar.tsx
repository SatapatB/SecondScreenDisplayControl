import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  EyeOff,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DisplayInfo,
  OutputStatus,
  OverlayState,
  ScalingMode,
  StageMonitorSize,
  StudioSource,
  TimerState,
  TransitionType,
} from '../../types/studio';
import { computeTimerDisplay } from '../../utils/timerMath';
import { StageCanvas } from '../StageCanvas';

interface MonitorsBarProps {
  studioMode: boolean;
  liveSource: StudioSource | null;
  previewSource: StudioSource | null;
  scaling: ScalingMode;
  transitionType: TransitionType;
  transitionDurationMs: number;
  blackout: boolean;
  freeze: boolean;
  timer: TimerState;
  overlays: OverlayState;
  refreshNonceMap: Record<string, number>;
  outputStatus: OutputStatus;
  selectedDisplay: DisplayInfo | null;
  masterMuted: boolean;
  masterVolume: number;
  timerSourceId: string | null;
  stageMonitorSize: StageMonitorSize;
  onChangeStageMonitorSize: (size: StageMonitorSize) => void;
  onChangeTransitionType: (t: TransitionType) => void;
  onChangeTransitionDuration: (ms: number) => void;
  onTake: () => void;
  onToggleBlackout: () => void;
  onToggleFreeze: () => void;
  onToggleOutput: () => void;
  onTimerStart: () => void;
  onTimerPause: () => void;
  onTimerReset: () => void;
  onSwitchLiveToSource: (id: string) => void;
  onToggleMasterMute: () => void;
  onChangeMasterVolume: (vol: number) => void;
  onMediaEnded?: (sourceId: string) => void;
}

export const MonitorsBar: React.FC<MonitorsBarProps> = ({
  studioMode,
  liveSource,
  previewSource,
  scaling,
  transitionType,
  transitionDurationMs,
  blackout,
  freeze,
  timer,
  overlays,
  refreshNonceMap,
  outputStatus,
  selectedDisplay,
  masterMuted,
  masterVolume,
  timerSourceId,
  stageMonitorSize,
  onChangeStageMonitorSize,
  onChangeTransitionType,
  onChangeTransitionDuration,
  onTake,
  onToggleBlackout,
  onToggleFreeze,
  onToggleOutput,
  onTimerStart,
  onTimerPause,
  onTimerReset,
  onSwitchLiveToSource,
  onToggleMasterMute,
  onChangeMasterVolume,
  onMediaEnded,
}) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    if (!timer.isRunning) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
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
  const displayPercent = masterMuted ? 0 : Math.round(masterVolume * 100);

  return (
    <section className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      {/* Left 8-col Bento Tile: Stage Monitor + Transition/Emergency Strip */}
      <div className="bento-tile flex flex-col justify-between rounded-2xl p-3 lg:col-span-8">
        {/* Top Control Strip inside Monitor Tile */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#c93737] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
              LIVE
            </span>
            <span className="truncate text-sm font-semibold text-zinc-100">
              {liveSource?.name ?? 'ยังไม่เลือก'}
            </span>
            {freeze ? (
              <span className="rounded-md bg-[#c28a22]/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-[#c28a22]/40">
                FROZEN
              </span>
            ) : null}
            {blackout ? (
              <span className="rounded-md bg-[#c93737]/20 px-2 py-0.5 text-[10px] font-semibold text-red-200 ring-1 ring-[#c93737]/40">
                BLACKOUT
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Stage Monitor Size S/M/L */}
            <div
              role="group"
              aria-label="ขนาดจอแสดงผลหลัก"
              className="flex items-center rounded-xl border border-white/[0.07] bg-[#1c1e24] p-0.5"
            >
              {(
                [
                  { id: 'sm', label: 'S' },
                  { id: 'md', label: 'M' },
                  { id: 'lg', label: 'L' },
                ] as const
              ).map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  aria-pressed={stageMonitorSize === sz.id}
                  title={`ขนาดจอหลัก: ${sz.label}`}
                  onClick={() => onChangeStageMonitorSize(sz.id)}
                  className={`bento-focus cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition duration-150 ease-out ${
                    stageMonitorSize === sz.id
                      ? 'bg-[#2a2e38] text-white'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>

            {/* Cut / Fade Selector */}
            <div className="flex items-center rounded-xl border border-white/[0.07] bg-[#1c1e24] p-0.5">
              <button
                type="button"
                aria-pressed={transitionType === 'cut'}
                onClick={() => onChangeTransitionType('cut')}
                className={`bento-focus flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition duration-150 ease-out ${
                  transitionType === 'cut'
                    ? 'bg-[#2a2e38] text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Scissors className="h-3 w-3" aria-hidden="true" />
                <span>Cut</span>
              </button>
              <button
                type="button"
                aria-pressed={transitionType === 'fade'}
                onClick={() => onChangeTransitionType('fade')}
                className={`bento-focus flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition duration-150 ease-out ${
                  transitionType === 'fade'
                    ? 'bg-[#2a2e38] text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Fade</span>
              </button>
            </div>

            {transitionType === 'fade' ? (
              <label className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-[#1c1e24] px-2.5 py-1 text-xs text-zinc-300">
                <span className="sr-only">ระยะเวลา Fade (ms)</span>
                <input
                  type="number"
                  min={100}
                  max={2000}
                  step={100}
                  value={transitionDurationMs}
                  onChange={(e) =>
                    onChangeTransitionDuration(
                      Math.max(100, Math.min(2000, Number(e.target.value) || 400))
                    )
                  }
                  className="bento-focus w-12 bg-transparent text-right font-medium tabular-nums text-zinc-100"
                />
                <span className="text-zinc-400">ms</span>
              </label>
            ) : null}

            <button
              type="button"
              aria-pressed={freeze}
              onClick={onToggleFreeze}
              title="ค้างภาพปัจจุบันบนจอ LED (คีย์ลัด: F)"
              className={`bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition duration-150 ease-out ${
                freeze
                  ? 'border-[#c28a22] bg-[#c28a22] text-zinc-950'
                  : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200 hover:bg-[#252830]'
              }`}
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Freeze [F]</span>
            </button>

            <button
              type="button"
              aria-pressed={blackout}
              onClick={onToggleBlackout}
              title="ตัดภาพเป็นจอดำทันที (คีย์ลัด: B)"
              className={`bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition duration-150 ease-out ${
                blackout
                  ? 'border-[#c93737] bg-[#c93737] text-white'
                  : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200 hover:bg-[#252830]'
              }`}
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Blackout [B]</span>
            </button>
          </div>
        </div>

        {/* Monitor Viewports */}
        {studioMode ? (
          <div
            className={`flex flex-col items-center gap-3 md:flex-row ${
              stageMonitorSize === 'sm'
                ? 'mx-auto w-full max-w-[560px]'
                : stageMonitorSize === 'md'
                ? 'mx-auto w-full max-w-[740px]'
                : 'w-full'
            }`}
          >
            {/* Preview Monitor */}
            <div className="flex w-full flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-1.5 px-0.5 text-xs">
                <span className="rounded-md bg-[#1f8a5b] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  PREVIEW
                </span>
                <span className="truncate font-medium text-zinc-200">
                  {previewSource?.name ?? 'ยังไม่เลือก'}
                </span>
              </div>
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#1f8a5b]/60 bg-black">
                <StageCanvas
                  source={previewSource}
                  role="monitor"
                  scaling={scaling}
                  transitionType="cut"
                  transitionDurationMs={0}
                  blackout={false}
                  freeze={false}
                  timer={timer}
                  overlays={overlays}
                  masterMuted
                  masterVolume={0}
                  showOverlays={false}
                  refreshNonce={previewSource ? refreshNonceMap[previewSource.id] ?? 0 : 0}
                />
              </div>
            </div>

            {/* Center TAKE Action */}
            <button
              type="button"
              onClick={onTake}
              className="bento-focus flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1f8a5b] px-4 py-2.5 text-xs font-semibold text-white transition duration-150 ease-out hover:bg-[#259d68]"
            >
              <span>TAKE</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
                Space
              </span>
            </button>

            {/* Program Monitor */}
            <div className="flex w-full flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-1.5 px-0.5 text-xs">
                <span className="rounded-md bg-[#c93737] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  PROGRAM
                </span>
                <span className="truncate font-medium text-zinc-200">
                  {liveSource?.name ?? 'ยังไม่เลือก'}
                </span>
              </div>
              <div
                data-program-stage="true"
                className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#c93737]/60 bg-black"
              >
                <StageCanvas
                  source={liveSource}
                  role="monitor"
                  scaling={scaling}
                  transitionType={transitionType}
                  transitionDurationMs={transitionDurationMs}
                  blackout={blackout}
                  freeze={freeze}
                  timer={timer}
                  overlays={overlays}
                  masterMuted
                  masterVolume={0}
                  showOverlays
                  onMediaEnded={onMediaEnded}
                  refreshNonce={liveSource ? refreshNonceMap[liveSource.id] ?? 0 : 0}
                />
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`mx-auto w-full ${
              stageMonitorSize === 'sm'
                ? 'max-w-[280px]'
                : stageMonitorSize === 'md'
                ? 'max-w-[380px]'
                : 'max-w-[520px]'
            }`}
          >
            <div
              data-program-stage="true"
              className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#c93737]/55 bg-black"
            >
              <StageCanvas
                source={liveSource}
                role="monitor"
                scaling={scaling}
                transitionType={transitionType}
                transitionDurationMs={transitionDurationMs}
                blackout={blackout}
                freeze={freeze}
                timer={timer}
                overlays={overlays}
                masterMuted
                masterVolume={0}
                showOverlays
                onMediaEnded={onMediaEnded}
                refreshNonce={liveSource ? refreshNonceMap[liveSource.id] ?? 0 : 0}
              />
            </div>
          </div>
        )}
      </div>

      {/* Right 4-col Compact Bento Cluster (1 Sleek Output Strip + 2 Mini Tiles) */}
      <div className="grid grid-cols-2 gap-3 lg:col-span-4">
        {/* Compact Horizontal LED Output Strip */}
        <div
          className={`col-span-2 flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition duration-150 ease-out ${
            outputStatus.open
              ? 'border-emerald-500/30 bg-[#121f1a]'
              : 'border-white/[0.08] bg-[#171920]'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  outputStatus.open ? 'bg-emerald-400' : 'bg-zinc-400'
                }`}
                aria-hidden="true"
              />
              <h2 className="truncate text-sm font-semibold text-zinc-100">
                {outputStatus.open ? 'จอ LED ออนแอร์' : 'จอ LED พร้อมใช้'}
              </h2>
            </div>
            <p className="mt-0.5 truncate pl-4 text-[11px] text-zinc-400">
              {selectedDisplay
                ? `${selectedDisplay.label}${selectedDisplay.isPrimary ? ' [จอหลัก]' : ' [Extend]'}`
                : 'กำลังตรวจหาจอแสดงผล...'}
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleOutput}
            className={`bento-focus flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition duration-150 ease-out ${
              outputStatus.open
                ? 'border border-emerald-400/25 bg-[#1d2e26] text-emerald-100 hover:bg-[#253b31]'
                : 'bg-[#3b6fd8] text-white hover:bg-[#4a7de3]'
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

        {/* Mini Bento Tile 1: Compact Countdown Timer */}
        <div className="bento-tile flex flex-col justify-between rounded-2xl p-3">
          <div className="flex items-center justify-between gap-1">
            <h3 className="text-xs font-semibold text-zinc-300">Timer</h3>
            <span className="truncate text-[10px] text-zinc-400">
              {timerDisplay.statusLabel}
            </span>
          </div>

          <div
            className={`my-1 text-center text-2xl font-semibold leading-none tabular-nums tracking-tight ${
              timerDisplay.blink ? 'led-blink' : ''
            }`}
            style={{ color: timerDisplay.color }}
          >
            {timerDisplay.text}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={timer.isRunning ? onTimerPause : onTimerStart}
              disabled={!timer.isRunning && !timerDisplay.canStart}
              aria-label={timer.isRunning ? 'หยุดตัวจับเวลาชั่วคราว' : 'เริ่มจับเวลา'}
              className="bento-focus flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-1.5 text-[11px] font-medium text-zinc-100 transition duration-150 ease-out hover:bg-[#252830] disabled:cursor-not-allowed disabled:opacity-40"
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
              className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] p-1.5 text-zinc-300 transition duration-150 ease-out hover:bg-[#252830] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {timerSourceId ? (
              <button
                type="button"
                onClick={() => onSwitchLiveToSource(timerSourceId)}
                aria-label="ส่ง Timer เต็มจอ LED"
                title="ส่ง Timer เต็มจอ LED"
                className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] p-1.5 text-zinc-300 transition duration-150 ease-out hover:bg-[#252830] hover:text-white"
              >
                <Tv className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Mini Bento Tile 2: Compact Master Audio Tile */}
        <div className="bento-tile flex flex-col justify-between rounded-2xl p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-zinc-300">เสียงหลัก</h3>
            <button
              type="button"
              aria-pressed={masterMuted}
              aria-label={masterMuted ? 'เปิดเสียงหลัก' : 'ปิดเสียงหลัก'}
              title={masterMuted ? 'เปิดเสียงหลัก' : 'ปิดเสียงหลัก'}
              onClick={onToggleMasterMute}
              className={`bento-focus cursor-pointer rounded-lg p-1 transition duration-150 ease-out ${
                masterMuted
                  ? 'bg-[#c93737]/20 text-red-300'
                  : 'bg-[#1c1e24] text-zinc-300 hover:bg-[#252830] hover:text-white'
              }`}
            >
              {masterMuted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="my-1 text-center">
            <span
              className={`text-xl font-semibold tabular-nums ${
                masterMuted ? 'text-red-300' : 'text-zinc-100'
              }`}
            >
              {masterMuted ? 'ปิดเสียง' : `${displayPercent}%`}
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
            className="bento-focus h-1.5 w-full cursor-pointer accent-[#6b9bff]"
          />
        </div>
      </div>
    </section>
  );
};
