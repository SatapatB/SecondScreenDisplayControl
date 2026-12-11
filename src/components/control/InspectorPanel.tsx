import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  FolderOpen,
  Layers,
  Minus,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Tv,
} from 'lucide-react';
import type {
  CornerPosition,
  OverlayState,
  StudioSource,
  TimerMode,
  TimerState,
} from '../../types/studio';
import { computeTimerDisplay, formatMmSs } from '../../utils/timerMath';
import { applyMediaLoopMode, resolveMediaLoopMode } from '../../utils/mediaUrl';

type InspectorTab = 'source' | 'timer' | 'overlays';

interface InspectorPanelProps {
  selectedSource: StudioSource | null;
  sources: StudioSource[];
  timer: TimerState;
  overlays: OverlayState;
  onUpdateSource: (source: StudioSource) => void;
  onRefreshSource: (id: string) => void;
  onInteractBrowser: (source: StudioSource) => void;
  onNavigateBrowser: (source: StudioSource, url: string) => void;
  onBrowserBack: (id: string) => void;
  onBrowserForward: (id: string) => void;
  onSwitchLiveToSource: (id: string) => void;
  onTimerStart: () => void;
  onTimerPause: () => void;
  onTimerReset: () => void;
  onTimerAdjust: (deltaMs: number) => void;
  onTimerSet: (minutes: number, seconds: number) => void;
  onTimerModeChange: (mode: TimerMode) => void;
  onTimerToggleCountUpBlink: (enabled: boolean) => void;
  onUpdateOverlays: (updater: (prev: OverlayState) => OverlayState) => void;
}

const CORNERS: { value: CornerPosition; label: string }[] = [
  { value: 'top-left', label: 'บนซ้าย' },
  { value: 'top-right', label: 'บนขวา' },
  { value: 'bottom-left', label: 'ล่างซ้าย' },
  { value: 'bottom-right', label: 'ล่างขวา' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedSource,
  sources,
  timer,
  overlays,
  onUpdateSource,
  onRefreshSource,
  onInteractBrowser,
  onNavigateBrowser,
  onBrowserBack,
  onBrowserForward,
  onSwitchLiveToSource,
  onTimerStart,
  onTimerPause,
  onTimerReset,
  onTimerAdjust,
  onTimerSet,
  onTimerModeChange,
  onTimerToggleCountUpBlink,
  onUpdateOverlays,
}) => {
  const timerMode: TimerMode = timer.mode === 'countup' ? 'countup' : 'countdown';
  const activeTimeConfigMs =
    timerMode === 'countup' ? timer.countUpLimitMs ?? 10 * 60 * 1000 : timer.configuredMs;

  const [tab, setTab] = useState<InspectorTab>('source');
  const [minInput, setMinInput] = useState(() =>
    Math.floor(activeTimeConfigMs / 60000)
  );
  const [secInput, setSecInput] = useState(() =>
    Math.floor((activeTimeConfigMs % 60000) / 1000)
  );
  const [now, setNow] = useState(() => Date.now());
  const [urlDraft, setUrlDraft] = useState('');

  useEffect(() => {
    setMinInput(Math.floor(activeTimeConfigMs / 60000));
    setSecInput(Math.floor((activeTimeConfigMs % 60000) / 1000));
  }, [timerMode, activeTimeConfigMs]);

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

  useEffect(() => {
    if (selectedSource?.type === 'browser') {
      setUrlDraft(selectedSource.browser?.url ?? '');
    }
  }, [selectedSource?.id, selectedSource?.browser?.url]);

  const timerDisplay = computeTimerDisplay(timer, now);
  const timerSource = sources.find((s) => s.type === 'timer') ?? null;

  const handlePickLogo = async () => {
    const filePath = await window.ledApi.pickImageFile();
    if (!filePath) return;
    onUpdateOverlays((prev) => ({
      ...prev,
      logo: { ...prev.logo, path: filePath, enabled: true },
    }));
  };

  return (
    <aside className="bento-tile flex min-h-0 w-full flex-col overflow-hidden rounded-2xl">
      {/* Recessed 3-Tab Segmented Switcher */}
      <div className="border-b border-white/[0.07] p-3">
        <div
          role="tablist"
          aria-label="แผงตั้งค่ารายละเอียด"
          className="grid grid-cols-3 rounded-xl border border-white/[0.06] bg-[#0f1014] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'source'}
            onClick={() => setTab('source')}
            className={`bento-focus flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition duration-150 ease-out ${
              tab === 'source'
                ? 'bg-[#252830] text-white'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Source</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'timer'}
            onClick={() => setTab('timer')}
            className={`bento-focus flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition duration-150 ease-out ${
              tab === 'timer'
                ? 'bg-[#252830] text-white'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Timer</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overlays'}
            onClick={() => setTab('overlays')}
            className={`bento-focus flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition duration-150 ease-out ${
              tab === 'overlays'
                ? 'bg-[#252830] text-white'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Overlays</span>
          </button>
        </div>
      </div>

      {/* Tab Body — Flat Dividers */}
      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {/* TAB 1: SOURCE INSPECTOR */}
        {tab === 'source' ? (
          selectedSource ? (
            <div className="divide-y divide-white/[0.07]">
              <div className="py-3.5">
                <h3 className="truncate text-sm font-semibold text-zinc-100">
                  {selectedSource.name}
                </h3>
                <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-400">
                  <span>ระดับเสียง Source</span>
                  <span className="font-medium tabular-nums text-zinc-200">
                    {Math.round(selectedSource.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="ระดับเสียง Source"
                  min={0}
                  max={1}
                  step={0.05}
                  value={selectedSource.volume}
                  onChange={(e) =>
                    onUpdateSource({
                      ...selectedSource,
                      volume: Number(e.target.value),
                    })
                  }
                  className="bento-focus mt-1.5 h-1.5 w-full cursor-pointer accent-[#6b9bff]"
                />
              </div>

              {selectedSource.type === 'browser' && selectedSource.browser ? (
                <div className="space-y-3 py-3.5">
                  <div className="text-xs font-semibold text-zinc-200">
                    ควบคุมหน้าเว็บ / YouTube
                  </div>
                  <button
                    type="button"
                    onClick={() => onInteractBrowser(selectedSource)}
                    className="bento-focus flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3b6fd8] py-2.5 text-xs font-semibold text-white transition duration-150 ease-out hover:bg-[#4a7de3]"
                  >
                    <MousePointerClick className="h-4 w-4" aria-hidden="true" />
                    <span>เปิดหน้าต่างควบคุมเว็บ (Interact)</span>
                  </button>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onBrowserBack(selectedSource.id)}
                      className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-1.5 text-xs font-medium text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Back</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onBrowserForward(selectedSource.id)}
                      className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-1.5 text-xs font-medium text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
                    >
                      <span>Fwd</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRefreshSource(selectedSource.id)}
                      className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-1.5 text-xs font-medium text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reload</span>
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      aria-label="URL หน้าเว็บ"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onNavigateBrowser(selectedSource, urlDraft);
                        }
                      }}
                      className="bento-focus min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] px-3 py-1.5 text-xs text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() => onNavigateBrowser(selectedSource, urlDraft)}
                      className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#252830] px-3 py-1.5 text-xs font-medium text-white transition duration-150 ease-out hover:bg-[#30343f]"
                    >
                      ไป
                    </button>
                  </div>
                </div>
              ) : null}

              {selectedSource.type === 'media' && selectedSource.media ? (
                <div className="space-y-3 py-3.5">
                  <div className="text-xs font-semibold text-zinc-200">ควบคุม Playlist</div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const len = selectedSource.media!.items.length;
                        if (len === 0) return;
                        const prevIdx =
                          (selectedSource.media!.currentIndex - 1 + len) % len;
                        onUpdateSource({
                          ...selectedSource,
                          media: { ...selectedSource.media!, currentIndex: prevIdx },
                        });
                      }}
                      className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-2 text-xs font-medium text-zinc-200 hover:bg-[#252830]"
                    >
                      <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>ก่อนหน้า</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSource({
                          ...selectedSource,
                          media: {
                            ...selectedSource.media!,
                            isPlaying: !selectedSource.media!.isPlaying,
                          },
                        })
                      }
                      className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#3b6fd8] py-2 text-xs font-semibold text-white hover:bg-[#4a7de3]"
                    >
                      {selectedSource.media.isPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const len = selectedSource.media!.items.length;
                        if (len === 0) return;
                        const nextIdx = (selectedSource.media!.currentIndex + 1) % len;
                        onUpdateSource({
                          ...selectedSource,
                          media: { ...selectedSource.media!, currentIndex: nextIdx },
                        });
                      }}
                      className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-2 text-xs font-medium text-zinc-200 hover:bg-[#252830]"
                    >
                      <span>ถัดไป</span>
                      <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(() => {
                      const currentLoop = resolveMediaLoopMode(selectedSource.media);
                      return (
                        <>
                          <button
                            type="button"
                            aria-pressed={currentLoop === 'one'}
                            onClick={() =>
                              onUpdateSource({
                                ...selectedSource,
                                media: applyMediaLoopMode(selectedSource.media!, 'one'),
                              })
                            }
                            className={`bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-medium transition duration-150 ease-out ${
                              currentLoop === 'one'
                                ? 'border-[#3b6fd8]/70 bg-[#3b6fd8]/25 text-[#93b4f5]'
                                : 'border-white/[0.08] bg-[#1c1e24] text-zinc-400 hover:bg-[#252830] hover:text-zinc-200'
                            }`}
                          >
                            <Repeat1 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>วนคลิปนี้</span>
                          </button>

                          <button
                            type="button"
                            aria-pressed={currentLoop === 'all'}
                            onClick={() =>
                              onUpdateSource({
                                ...selectedSource,
                                media: applyMediaLoopMode(selectedSource.media!, 'all'),
                              })
                            }
                            className={`bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-medium transition duration-150 ease-out ${
                              currentLoop === 'all'
                                ? 'border-[#1f8a5b]/70 bg-[#1f8a5b]/25 text-emerald-300'
                                : 'border-white/[0.08] bg-[#1c1e24] text-zinc-400 hover:bg-[#252830] hover:text-zinc-200'
                            }`}
                          >
                            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>วนทั้งหมด</span>
                          </button>

                          <button
                            type="button"
                            aria-pressed={currentLoop === 'off'}
                            onClick={() =>
                              onUpdateSource({
                                ...selectedSource,
                                media: applyMediaLoopMode(selectedSource.media!, 'off'),
                              })
                            }
                            className={`bento-focus flex cursor-pointer items-center justify-center rounded-xl border py-1.5 text-[11px] font-medium transition duration-150 ease-out ${
                              currentLoop === 'off'
                                ? 'border-white/25 bg-[#2a2e38] text-zinc-100'
                                : 'border-white/[0.08] bg-[#1c1e24] text-zinc-400 hover:bg-[#252830] hover:text-zinc-200'
                            }`}
                          >
                            <span>ไม่วน</span>
                          </button>
                        </>
                      );
                    })()}
                  </div>

                  <div className="max-h-52 space-y-1 overflow-y-auto">
                    {selectedSource.media.items.map((item, idx) => {
                      const active = idx === selectedSource.media!.currentIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            onUpdateSource({
                              ...selectedSource,
                              media: {
                                ...selectedSource.media!,
                                currentIndex: idx,
                                isPlaying: true,
                              },
                            })
                          }
                          className={`bento-focus flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition duration-150 ease-out ${
                            active
                              ? 'bg-[#252830] font-semibold text-white ring-1 ring-white/15'
                              : 'bg-[#191b20] text-zinc-300 hover:bg-[#21242b]'
                          }`}
                        >
                          <span className="truncate">
                            {idx + 1}. {item.name}
                          </span>
                          <span className="ml-2 text-[10px] uppercase text-zinc-500">
                            {item.kind}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="py-6 text-xs text-zinc-400">เลือก Source เพื่อตั้งค่า</div>
          )
        ) : null}

        {/* TAB 2: COUNTDOWN / COUNT-UP TIMER */}
        {tab === 'timer' ? (
          <div className="divide-y divide-white/[0.07]">
            <div className="py-3.5 text-center">
              {/* Mode Switcher */}
              <div
                role="group"
                aria-label="รูปแบบการจับเวลา"
                className="mb-3 grid grid-cols-2 rounded-xl border border-white/[0.06] bg-[#0f1014] p-1"
              >
                <button
                  type="button"
                  aria-pressed={timerMode === 'countdown'}
                  onClick={() => onTimerModeChange('countdown')}
                  className={`bento-focus cursor-pointer rounded-lg py-1.5 text-xs font-medium transition duration-150 ease-out ${
                    timerMode === 'countdown'
                      ? 'bg-[#252830] text-white'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  นับถอยหลัง
                </button>
                <button
                  type="button"
                  aria-pressed={timerMode === 'countup'}
                  onClick={() => onTimerModeChange('countup')}
                  className={`bento-focus cursor-pointer rounded-lg py-1.5 text-xs font-medium transition duration-150 ease-out ${
                    timerMode === 'countup'
                      ? 'bg-[#252830] text-white'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  เริ่ม 00:00 (เดินหน้า)
                </button>
              </div>

              <div
                className={`text-4xl font-semibold leading-none tabular-nums ${
                  timerDisplay.blink ? 'led-blink' : ''
                }`}
                style={{ color: timerDisplay.color }}
              >
                {timerDisplay.text}
              </div>
              <div className="mt-1.5 text-xs text-zinc-400">
                {timerDisplay.statusLabel}
                {timerMode === 'countup'
                  ? ` • แดงเมื่อเกิน ${formatMmSs(timer.countUpLimitMs ?? 10 * 60 * 1000)}`
                  : ''}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                {timerSource ? (
                  <button
                    type="button"
                    onClick={() => onSwitchLiveToSource(timerSource.id)}
                    className="bento-focus flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#c93737]/40 bg-[#c93737]/15 py-2 text-xs font-medium text-red-200 transition duration-150 ease-out hover:bg-[#c93737]/25"
                  >
                    <Tv className="h-3.5 w-3.5" aria-hidden="true" />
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
                  className={`bento-focus flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition duration-150 ease-out ${
                    overlays.timerPip.enabled
                      ? 'border-[#1f8a5b]/60 bg-[#1f8a5b]/20 text-emerald-200'
                      : 'border-white/[0.08] bg-[#1c1e24] text-zinc-200 hover:bg-[#252830]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {overlays.timerPip.enabled ? 'ซ่อน Timer มุมจอ' : 'แสดง Timer มุมจอ'}
                  </span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 py-3.5">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!timerDisplay.canStart}
                  onClick={onTimerStart}
                  className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#1f8a5b] py-2 text-xs font-semibold text-white transition duration-150 ease-out hover:bg-[#259d68] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>เริ่ม</span>
                </button>
                <button
                  type="button"
                  disabled={!timer.isRunning}
                  onClick={onTimerPause}
                  className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#c28a22] py-2 text-xs font-semibold text-zinc-950 transition duration-150 ease-out hover:bg-[#d1972c] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>หยุด</span>
                </button>
                <button
                  type="button"
                  onClick={onTimerReset}
                  className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-2 text-xs font-medium text-zinc-100 transition duration-150 ease-out hover:bg-[#252830]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>รีเซ็ต</span>
                </button>
              </div>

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
                    className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] py-1.5 text-xs font-medium tabular-nums text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
                  >
                    {adj.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 py-3.5">
              <div className="text-xs font-semibold text-zinc-200">
                {timerMode === 'countup' ? 'เตือนสีแดงเมื่อเกิน & Preset' : 'ตั้งเวลา & Preset'}
              </div>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label htmlFor="timer-min" className="mb-1 block text-[11px] text-zinc-400">
                    นาที
                  </label>
                  <input
                    id="timer-min"
                    type="number"
                    min={0}
                    max={999}
                    value={minInput}
                    onChange={(e) => setMinInput(Number(e.target.value) || 0)}
                    className="bento-focus w-full rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2.5 py-1.5 text-sm font-semibold tabular-nums text-white"
                  />
                </div>
                <div className="flex-1">
                  <label htmlFor="timer-sec" className="mb-1 block text-[11px] text-zinc-400">
                    วินาที
                  </label>
                  <input
                    id="timer-sec"
                    type="number"
                    min={0}
                    max={59}
                    value={secInput}
                    onChange={(e) => setSecInput(Number(e.target.value) || 0)}
                    className="bento-focus w-full rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2.5 py-1.5 text-sm font-semibold tabular-nums text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onTimerSet(minInput, secInput)}
                  className="bento-focus cursor-pointer rounded-xl bg-[#3b6fd8] px-3.5 py-2 text-xs font-semibold text-white transition duration-150 ease-out hover:bg-[#4a7de3]"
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
                    className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] py-1.5 text-xs font-medium text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
                  >
                    {m} นาที
                  </button>
                ))}
              </div>
              {timerMode === 'countup' ? (
                <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={Boolean(timer.countUpBlink)}
                    onChange={(e) => onTimerToggleCountUpBlink(e.target.checked)}
                    className="bento-focus h-3.5 w-3.5 cursor-pointer accent-[#c93737]"
                  />
                  <span>กะพริบเตือนเมื่อเกินเวลาที่กำหนด</span>
                </label>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* TAB 3: DSK OVERLAYS — Flat Sections */}
        {tab === 'overlays' ? (
          <div className="divide-y divide-white/[0.07]">
            {/* Ticker */}
            <div className="space-y-2.5 py-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="ov-ticker" className="text-xs font-semibold text-zinc-100">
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
                  className="bento-focus h-4 w-4 cursor-pointer accent-[#3b6fd8]"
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
                className="bento-focus w-full rounded-xl border border-white/[0.08] bg-[#1c1e24] p-2 text-xs text-zinc-100"
                placeholder="พิมพ์ข้อความวิ่งหรือป้ายประกาศ..."
              />
              <div className="grid grid-cols-2 gap-2 text-xs">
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
                  className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2 py-1.5 text-zinc-200"
                >
                  <option value="bottom">ตำแหน่ง: ด้านล่าง</option>
                  <option value="top">ตำแหน่ง: ด้านบน</option>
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
                  className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2 py-1.5 text-zinc-200"
                >
                  <option value="scroll">วิ่งเลื่อน (Ticker)</option>
                  <option value="static">ป้ายนิ่งกลางจอ</option>
                </select>
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-400">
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
                  className="bento-focus w-32 cursor-pointer accent-[#6b9bff]"
                />
              </div>
            </div>

            {/* Clock */}
            <div className="space-y-2.5 py-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="ov-clock" className="text-xs font-semibold text-zinc-100">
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
                  className="bento-focus h-4 w-4 cursor-pointer accent-[#3b6fd8]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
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
                  className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2 py-1.5 text-zinc-200"
                >
                  {CORNERS.map((c) => (
                    <option key={c.value} value={c.value}>
                      มุม: {c.label}
                    </option>
                  ))}
                </select>
                <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                  <input
                    type="checkbox"
                    checked={overlays.clock.showSeconds}
                    onChange={(e) =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        clock: { ...prev.clock, showSeconds: e.target.checked },
                      }))
                    }
                    className="bento-focus cursor-pointer accent-[#3b6fd8]"
                  />
                  <span>แสดงวินาที</span>
                </label>
              </div>
            </div>

            {/* Logo */}
            <div className="space-y-2.5 py-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="ov-logo" className="text-xs font-semibold text-zinc-100">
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
                  className="bento-focus h-4 w-4 cursor-pointer accent-[#3b6fd8]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handlePickLogo()}
                className="bento-focus flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-2 text-xs font-medium text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {overlays.logo.path ? 'เปลี่ยนไฟล์โลโก้' : 'เลือกไฟล์โลโก้ (รูป / วิดีโอ)'}
                </span>
              </button>
              {overlays.logo.path ? (
                <div className="truncate text-[11px] text-zinc-400" title={overlays.logo.path}>
                  ไฟล์: {overlays.logo.path.split(/[\\/]/).pop()}
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  aria-label="ตำแหน่งโลโก้"
                  value={overlays.logo.position}
                  onChange={(e) =>
                    onUpdateOverlays((prev) => ({
                      ...prev,
                      logo: { ...prev.logo, position: e.target.value as CornerPosition },
                    }))
                  }
                  className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2 py-1.5 text-zinc-200"
                >
                  {CORNERS.map((c) => (
                    <option key={c.value} value={c.value}>
                      มุม: {c.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1 text-zinc-300">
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
                    className="bento-focus w-16 rounded-xl border border-white/[0.08] bg-[#1c1e24] px-1.5 py-1 text-center text-zinc-100"
                  />
                  <span>px</span>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>ความโปร่งใส ({Math.round(overlays.logo.opacity * 100)}%)</span>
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
                  className="bento-focus w-32 cursor-pointer accent-[#6b9bff]"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={Boolean(overlays.logo.blendScreen)}
                  onChange={(e) =>
                    onUpdateOverlays((prev) => ({
                      ...prev,
                      logo: { ...prev.logo, blendScreen: e.target.checked },
                    }))
                  }
                  className="bento-focus h-3.5 w-3.5 cursor-pointer accent-[#3b6fd8]"
                />
                <span>ตัดพื้นหลังดำ (Screen Blend สำหรับวิดีโอ)</span>
              </label>
            </div>

            {/* Timer PiP */}
            <div className="space-y-2.5 py-3.5">
              <div className="flex items-center justify-between">
                <label htmlFor="ov-pip" className="text-xs font-semibold text-zinc-100">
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
                  className="bento-focus h-4 w-4 cursor-pointer accent-[#3b6fd8]"
                />
              </div>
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
                className="bento-focus w-full cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2 py-1.5 text-xs text-zinc-200"
              >
                {CORNERS.map((c) => (
                  <option key={c.value} value={c.value}>
                    มุม: {c.label}
                  </option>
                ))}
              </select>

              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>ขนาด ({Math.round(overlays.timerPip.scale * 100)}%)</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOverlays((prev) => ({
                        ...prev,
                        timerPip: { ...prev.timerPip, scale: 1 },
                      }))
                    }
                    className="bento-focus cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-zinc-300 hover:bg-[#252830] hover:text-white"
                  >
                    รีเซ็ต 100%
                  </button>
                </div>
                <div className="flex items-center gap-2">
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
                    className="bento-focus cursor-pointer rounded-lg border border-white/[0.08] bg-[#1c1e24] p-1.5 text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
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
                    className="bento-focus h-1.5 flex-1 cursor-pointer accent-[#6b9bff]"
                  />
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
                    className="bento-focus cursor-pointer rounded-lg border border-white/[0.08] bg-[#1c1e24] p-1.5 text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
};
