import React from 'react';
import {
  ArrowRight,
  EyeOff,
  Minus,
  Pause,
  Plus,
  Scissors,
  Sparkles,
} from 'lucide-react';
import type {
  OverlayState,
  ScalingMode,
  StudioSource,
  TimerState,
  TransitionType,
} from '../../types/studio';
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
  stageMonitorScale: number;
  onChangeStageMonitorScale: (scale: number) => void;
  onChangeTransitionType: (t: TransitionType) => void;
  onChangeTransitionDuration: (ms: number) => void;
  onTake: () => void;
  onToggleBlackout: () => void;
  onToggleFreeze: () => void;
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
  stageMonitorScale,
  onChangeStageMonitorScale,
  onChangeTransitionType,
  onChangeTransitionDuration,
  onTake,
  onToggleBlackout,
  onToggleFreeze,
  onMediaEnded,
}) => {
  const clampedScale = Math.max(45, Math.min(100, stageMonitorScale || 75));
  const directMaxWidthPx = Math.round(210 + ((clampedScale - 45) / 55) * 330);

  return (
    <section className="bento-tile flex flex-col justify-between rounded-2xl p-3">
      {/* Top Control Strip inside Monitor Tile */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#cf3636] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
            LIVE
          </span>
          <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {liveSource?.name ?? 'ยังไม่เลือก'}
          </span>
          {freeze ? (
            <span className="rounded-md bg-[#c9881c]/20 px-2 py-0.5 text-[10px] font-semibold text-[#c9881c] ring-1 ring-[#c9881c]/40">
              FROZEN
            </span>
          ) : null}
          {blackout ? (
            <span className="rounded-md bg-[#cf3636]/15 px-2 py-0.5 text-[10px] font-semibold text-[#cf3636] ring-1 ring-[#cf3636]/35">
              BLACKOUT
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Smooth Stage Monitor Size Slider (matching Source card slider) */}
          <div
            className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2 py-1"
            title={`ปรับขนาดจอตัวอย่าง (${clampedScale}%)`}
          >
            <button
              type="button"
              aria-label="ย่อขนาดจอตัวอย่าง"
              title="ย่อขนาดจอตัวอย่าง"
              onClick={() => onChangeStageMonitorScale(Math.max(45, clampedScale - 10))}
              className="bento-focus cursor-pointer rounded p-0.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            >
              <Minus className="h-3 w-3" aria-hidden="true" />
            </button>
            <input
              type="range"
              aria-label="ปรับขนาดจอตัวอย่าง"
              min={45}
              max={100}
              step={5}
              value={clampedScale}
              onChange={(e) => onChangeStageMonitorScale(Number(e.target.value))}
              className="bento-focus h-1 w-16 cursor-pointer accent-[var(--accent)] sm:w-20"
            />
            <button
              type="button"
              aria-label="ขยายขนาดจอตัวอย่าง"
              title="ขยายขนาดจอตัวอย่าง"
              onClick={() => onChangeStageMonitorScale(Math.min(100, clampedScale + 10))}
              className="bento-focus cursor-pointer rounded p-0.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {/* Cut / Fade Selector */}
          <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5">
            <button
              type="button"
              aria-pressed={transitionType === 'cut'}
              onClick={() => onChangeTransitionType('cut')}
              className={`bento-focus flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition duration-150 ease-out ${
                transitionType === 'cut'
                  ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                  ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>Fade</span>
            </button>
          </div>

          {transitionType === 'fade' ? (
            <label className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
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
                className="bento-focus w-12 bg-transparent text-right font-medium tabular-nums text-[var(--text-primary)]"
              />
              <span>ms</span>
            </label>
          ) : null}

          <button
            type="button"
            aria-pressed={freeze}
            onClick={onToggleFreeze}
            title="ค้างภาพปัจจุบันบนจอ LED (คีย์ลัด: F)"
            className={`bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition duration-150 ease-out ${
              freeze
                ? 'border-[#c9881c] bg-[#c9881c] text-zinc-950'
                : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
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
                ? 'border-[#cf3636] bg-[#cf3636] text-white'
                : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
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
          className="mx-auto flex w-full flex-col items-center gap-3 md:flex-row"
          style={{ width: `${clampedScale}%`, minWidth: 'min(100%, 440px)' }}
        >
          {/* Preview Monitor */}
          <div className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-1.5 px-0.5 text-xs">
              <span className="rounded-md bg-[var(--cta-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cta-fg)]">
                PREVIEW
              </span>
              <span className="truncate font-medium text-[var(--text-secondary)]">
                {previewSource?.name ?? 'ยังไม่เลือก'}
              </span>
            </div>
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--accent)] bg-black">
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
            className="bento-focus flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--cta-fg)] transition duration-150 ease-out hover:bg-[var(--cta-hover)]"
          >
            <span>TAKE</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
            <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--cta-fg)]">
              Space
            </span>
          </button>

          {/* Program Monitor */}
          <div className="flex w-full min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-1.5 px-0.5 text-xs">
              <span className="rounded-md bg-[#cf3636] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                PROGRAM
              </span>
              <span className="truncate font-medium text-[var(--text-secondary)]">
                {liveSource?.name ?? 'ยังไม่เลือก'}
              </span>
            </div>
            <div
              data-program-stage="true"
              className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#cf3636]/65 bg-black"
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
        <div className="mx-auto w-full" style={{ maxWidth: `${directMaxWidthPx}px` }}>
          <div
            data-program-stage="true"
            className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#cf3636]/65 bg-black"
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
    </section>
  );
};
