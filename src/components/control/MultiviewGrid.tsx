import React, { useState } from 'react';
import {
  Cable,
  Camera,
  Clock,
  Film,
  Globe,
  Minus,
  Monitor,
  MousePointerClick,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  PickedMediaFile,
  ScalingMode,
  SourceType,
  StudioSource,
  TimerState,
} from '../../types/studio';
import { extractDroppedMediaFiles, resolveMediaLoopMode } from '../../utils/mediaUrl';
import { SourceRenderer } from '../SourceRenderer';

interface MultiviewGridProps {
  sources: StudioSource[];
  allSourcesCount: number;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  liveSourceId: string | null;
  previewSourceId: string | null;
  selectedSourceId: string | null;
  cardWidthPx: number;
  onChangeCardWidthPx: (px: number) => void;
  studioMode: boolean;
  scaling: ScalingMode;
  timer: TimerState;
  refreshNonceMap: Record<string, number>;
  onActivateSource: (id: string) => void;
  onSelectSourceForEdit: (source: StudioSource) => void;
  onToggleSourceMute: (id: string) => void;
  onToggleSourceLoop: (id: string) => void;
  onDeleteSource: (id: string) => void;
  onRefreshSource: (id: string) => void;
  onInteractBrowser: (source: StudioSource) => void;
  onDropMediaFiles: (files: PickedMediaFile[], targetSourceId?: string) => void;
  onOpenAddModal: () => void;
}

const TYPE_META: Record<SourceType, { label: string; icon: React.ReactNode }> = {
  media: { label: 'Media', icon: <Film className="h-3 w-3" aria-hidden="true" /> },
  camera: { label: 'Camera', icon: <Camera className="h-3 w-3" aria-hidden="true" /> },
  dshow: { label: 'Analog AV', icon: <Cable className="h-3 w-3" aria-hidden="true" /> },
  desktop: { label: 'Capture', icon: <Monitor className="h-3 w-3" aria-hidden="true" /> },
  browser: { label: 'Web', icon: <Globe className="h-3 w-3" aria-hidden="true" /> },
  timer: { label: 'Timer', icon: <Clock className="h-3 w-3" aria-hidden="true" /> },
};

export const MultiviewGrid: React.FC<MultiviewGridProps> = ({
  sources,
  allSourcesCount,
  searchQuery,
  onChangeSearch,
  liveSourceId,
  previewSourceId,
  selectedSourceId,
  cardWidthPx,
  onChangeCardWidthPx,
  studioMode,
  scaling,
  timer,
  refreshNonceMap,
  onActivateSource,
  onSelectSourceForEdit,
  onToggleSourceMute,
  onToggleSourceLoop,
  onDeleteSource,
  onRefreshSource,
  onInteractBrowser,
  onDropMediaFiles,
  onOpenAddModal,
}) => {
  const [isDraggingGrid, setIsDraggingGrid] = useState(false);
  const [dragTargetSourceId, setDragTargetSourceId] = useState<string | null>(null);

  const hasDraggedFiles = (e: React.DragEvent): boolean =>
    Array.from(e.dataTransfer?.types ?? []).includes('Files');

  const handleGridDragOver = (e: React.DragEvent) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDraggingGrid) setIsDraggingGrid(true);
  };

  const handleGridDragLeave = (e: React.DragEvent) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setIsDraggingGrid(false);
    setDragTargetSourceId(null);
  };

  const handleGridDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingGrid(false);
    setDragTargetSourceId(null);
    if (!e.dataTransfer?.files?.length) return;
    const dropped = extractDroppedMediaFiles(e.dataTransfer.files);
    if (dropped.length > 0) {
      onDropMediaFiles(dropped);
    }
  };

  return (
    <div
      onDragOver={handleGridDragOver}
      onDragLeave={handleGridDragLeave}
      onDrop={handleGridDrop}
      className={`bento-tile relative flex min-h-0 flex-1 flex-col rounded-2xl p-4 transition duration-150 ease-out ${
        isDraggingGrid ? 'ring-2 ring-[#3b6fd8]' : ''
      }`}
    >
      {isDraggingGrid ? (
        <div className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#6b9bff] bg-[#0b0c0e]/85 text-center backdrop-blur-sm">
          <Upload className="h-7 w-7 text-[#6b9bff]" aria-hidden="true" />
          <p className="text-sm font-semibold text-zinc-100">
            {dragTargetSourceId
              ? 'วางเพื่อเพิ่มไฟล์ลงใน Playlist นี้'
              : 'วางไฟล์รูปภาพหรือวิดีโอที่นี่เพื่อสร้าง Source ใหม่'}
          </p>
          <p className="text-xs text-zinc-400">
            รองรับ MP4, MOV, WebM, PNG, JPG, GIF
          </p>
        </div>
      ) : null}
      {/* Header Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-zinc-100">
            Input Sources
          </h2>
          <span className="text-xs font-medium tabular-nums text-zinc-400">
            ({sources.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Card Size Control */}
          <div
            className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] px-2 py-1"
            title="ปรับขนาดการ์ด Source"
          >
            <button
              type="button"
              aria-label="ย่อขนาดจอ Source"
              title="ย่อขนาดจอ Source"
              onClick={() => onChangeCardWidthPx(Math.max(120, cardWidthPx - 25))}
              className="bento-focus cursor-pointer rounded p-0.5 text-zinc-400 transition duration-150 ease-out hover:bg-[#252830] hover:text-zinc-100"
            >
              <Minus className="h-3 w-3" aria-hidden="true" />
            </button>
            <input
              type="range"
              aria-label="ปรับขนาดจอ Source"
              min={120}
              max={360}
              step={15}
              value={Math.max(120, Math.min(360, cardWidthPx))}
              onChange={(e) => onChangeCardWidthPx(Number(e.target.value))}
              className="bento-focus h-1 w-16 cursor-pointer accent-[#6b9bff] sm:w-20"
            />
            <button
              type="button"
              aria-label="ขยายขนาดจอ Source"
              title="ขยายขนาดจอ Source"
              onClick={() => onChangeCardWidthPx(Math.min(360, cardWidthPx + 25))}
              className="bento-focus cursor-pointer rounded p-0.5 text-zinc-400 transition duration-150 ease-out hover:bg-[#252830] hover:text-zinc-100"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="ค้นหา Source"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="ค้นหา..."
              className="bento-focus w-32 rounded-xl border border-white/[0.08] bg-[#1c1e24] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 sm:w-40"
            />
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="bento-focus flex cursor-pointer items-center gap-1 rounded-xl border border-white/[0.08] bg-[#1c1e24] px-3 py-1.5 text-xs font-medium text-zinc-200 transition duration-150 ease-out hover:bg-[#252830] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เพิ่ม</span>
          </button>
        </div>
      </div>

      {/* Sources Grid */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {sources.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 py-10 text-center">
            <p className="text-sm font-medium text-zinc-300">
              ไม่พบ Source ที่ตรงกับการค้นหา
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              ลองล้างคำค้นหา หรือกดปุ่ม &ldquo;เพิ่ม Source&rdquo; ด้านบน
            </p>
          </div>
        ) : (
          <div
            className="grid gap-2.5"
            style={{
              gridTemplateColumns: `repeat(auto-fill, minmax(${Math.max(
                120,
                Math.min(360, cardWidthPx)
              )}px, 1fr))`,
            }}
          >
            {sources.map((source, index) => {
              const isLive = source.id === liveSourceId;
              const isPreview = studioMode && source.id === previewSourceId;
              const isSelected = source.id === selectedSourceId;
              const meta = TYPE_META[source.type];

              let borderClass = 'border-white/[0.07] hover:border-white/20';
              if (dragTargetSourceId === source.id) {
                borderClass = 'border-[#6b9bff] ring-2 ring-[#6b9bff]/60';
              } else if (isLive) {
                borderClass = 'border-[#c93737]/80 ring-1 ring-[#c93737]/50';
              } else if (isPreview) {
                borderClass = 'border-[#1f8a5b]/80 ring-1 ring-[#1f8a5b]/50';
              } else if (isSelected) {
                borderClass = 'border-zinc-400/50';
              }

              return (
                <div
                  key={source.id}
                  onDragOver={(e) => {
                    if (source.type !== 'media' || !hasDraggedFiles(e)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'copy';
                    setIsDraggingGrid(true);
                    setDragTargetSourceId(source.id);
                  }}
                  onDragLeave={() => {
                    if (dragTargetSourceId === source.id) {
                      setDragTargetSourceId(null);
                    }
                  }}
                  onDrop={(e) => {
                    if (source.type !== 'media' || !e.dataTransfer?.files?.length) return;
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDraggingGrid(false);
                    setDragTargetSourceId(null);
                    const dropped = extractDroppedMediaFiles(e.dataTransfer.files);
                    if (dropped.length > 0) {
                      onDropMediaFiles(dropped, source.id);
                    }
                  }}
                  className={`flex flex-col overflow-hidden rounded-xl border bg-[#191b20] transition duration-150 ease-out ${borderClass}`}
                >
                  {/* Live Thumbnail Viewport */}
                  <button
                    type="button"
                    onClick={() => onActivateSource(source.id)}
                    aria-label={`สลับไปยัง ${source.name}${isLive ? ' (กำลังแสดงผล LIVE)' : ''}`}
                    className="bento-focus relative aspect-video w-full cursor-pointer overflow-hidden bg-black text-left"
                  >
                    <SourceRenderer
                      source={source}
                      role="thumbnail"
                      scaling={scaling}
                      timer={timer}
                      shouldPlayAudio={false}
                      volume={0}
                      refreshNonce={refreshNonceMap[source.id] ?? 0}
                    />

                    {/* Top Status Badges */}
                    <div className="pointer-events-none absolute left-2 right-2 top-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span
                          title={index < 9 ? `คีย์ลัดแป้นพิมพ์: กดเลข ${index + 1}` : `Source ลำดับที่ ${index + 1}`}
                          className="rounded-md bg-zinc-950/85 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-100 ring-1 ring-white/15"
                        >
                          {index + 1}
                        </span>
                        <span className="flex items-center gap-1 rounded-md bg-zinc-950/85 px-1.5 py-0.5 text-[10px] font-medium text-zinc-200 ring-1 ring-white/15">
                          {meta.icon}
                          {meta.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {isLive ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#c93737] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white">
                            <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                            LIVE
                          </span>
                        ) : null}
                        {isPreview && !isLive ? (
                          <span className="rounded-md bg-[#1f8a5b] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white">
                            PVW
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  {/* Card Footer */}
                  <div
                    className={`flex items-center justify-between gap-1.5 border-t border-white/[0.06] ${
                      cardWidthPx <= 200 ? 'px-2 py-1.5' : 'px-3 py-2'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onActivateSource(source.id)}
                      className="bento-focus min-w-0 flex-1 cursor-pointer rounded text-left"
                    >
                      <div className="truncate text-xs font-medium text-zinc-100">
                        {source.name}
                      </div>
                      {cardWidthPx > 200 ? (
                        <div className="truncate text-[11px] text-zinc-400">
                          {source.type === 'media' &&
                            `${source.media?.items.length ?? 0} ไฟล์ใน Playlist`}
                          {source.type === 'camera' && (source.camera?.deviceLabel || 'Camera')}
                          {source.type === 'dshow' &&
                            `${source.dshow?.deviceName || 'Analog AV'}${
                              source.dshow?.crossbarPin === 1
                                ? ' (Composite)'
                                : source.dshow?.crossbarPin === 2
                                ? ' (S-Video)'
                                : source.dshow?.crossbarPin === 0
                                ? ' (Tuner)'
                                : ''
                            }`}
                          {source.type === 'desktop' &&
                            (source.desktop?.sourceName || 'Screen/Window')}
                          {source.type === 'browser' && (source.browser?.url || 'Web URL')}
                          {source.type === 'timer' && 'ระบบนับถอยหลัง'}
                        </div>
                      ) : null}
                    </button>

                    <div className="flex items-center gap-1">
                      {source.type === 'browser' ? (
                        <button
                          type="button"
                          onClick={() => onInteractBrowser(source)}
                          title="เปิดหน้าต่างควบคุมเว็บ / เล่น YouTube"
                          className="bento-focus flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-[#252830] px-2 py-1 text-[10px] font-medium text-zinc-100 transition duration-150 ease-out hover:bg-[#30343f]"
                        >
                          <MousePointerClick className="h-3 w-3" aria-hidden="true" />
                          <span>ควบคุม</span>
                        </button>
                      ) : null}

                      {source.type === 'media' && source.media ? (
                        (() => {
                          const loopMode = resolveMediaLoopMode(source.media);
                          const isOne = loopMode === 'one';
                          const isAll = loopMode === 'all';
                          return (
                            <button
                              type="button"
                              aria-pressed={loopMode !== 'off'}
                              aria-label={`โหมดวนซ้ำ ${source.name}: ${
                                isOne ? 'วนคลิปนี้' : isAll ? 'วนทั้ง Playlist' : 'ไม่วน'
                              }`}
                              title={
                                isOne
                                  ? 'วนคลิปนี้ซ้ำ (Loop 1) — คลิกเพื่อเปลี่ยน'
                                  : isAll
                                  ? 'วนทั้ง Playlist — คลิกเพื่อเปลี่ยนเป็น วนคลิปนี้'
                                  : 'ไม่วนซ้ำ — คลิกเพื่อเปิดวนซ้ำ'
                              }
                              onClick={() => onToggleSourceLoop(source.id)}
                              className={`bento-focus cursor-pointer rounded-lg p-1.5 transition duration-150 ease-out ${
                                isOne
                                  ? 'bg-[#3b6fd8]/25 text-[#93b4f5]'
                                  : isAll
                                  ? 'bg-[#1f8a5b]/20 text-emerald-300'
                                  : 'text-zinc-500 hover:bg-[#252830] hover:text-zinc-200'
                              }`}
                            >
                              {isOne ? (
                                <Repeat1 className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          );
                        })()
                      ) : null}

                      {source.type !== 'timer' ? (
                        <button
                          type="button"
                          aria-pressed={source.muted}
                          aria-label={
                            source.muted
                              ? `เปิดเสียง ${source.name}`
                              : `ปิดเสียง ${source.name}`
                          }
                          title={source.muted ? 'เปิดเสียง Source นี้' : 'ปิดเสียง Source นี้'}
                          onClick={() => onToggleSourceMute(source.id)}
                          className={`bento-focus cursor-pointer rounded-lg p-1.5 transition duration-150 ease-out ${
                            source.muted
                              ? 'bg-[#c93737]/20 text-red-300'
                              : 'text-zinc-400 hover:bg-[#252830] hover:text-zinc-100'
                          }`}
                        >
                          {source.muted ? (
                            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      ) : null}

                      {(source.type === 'camera' ||
                        source.type === 'dshow' ||
                        source.type === 'desktop' ||
                        source.type === 'browser') && (
                        <button
                          type="button"
                          aria-label={`รีเฟรช ${source.name}`}
                          title="รีเฟรชสัญญาณ"
                          onClick={() => onRefreshSource(source.id)}
                          className="bento-focus cursor-pointer rounded-lg p-1.5 text-zinc-400 transition duration-150 ease-out hover:bg-[#252830] hover:text-zinc-100"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        aria-label={`แก้ไข ${source.name}`}
                        title="แก้ไข Source"
                        onClick={() => onSelectSourceForEdit(source)}
                        className="bento-focus cursor-pointer rounded-lg p-1.5 text-zinc-400 transition duration-150 ease-out hover:bg-[#252830] hover:text-zinc-100"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {allSourcesCount > 1 ? (
                        <button
                          type="button"
                          aria-label={`ลบ ${source.name}`}
                          title="ลบ Source"
                          onClick={() => onDeleteSource(source.id)}
                          className="bento-focus ml-1 cursor-pointer rounded-lg p-1.5 text-zinc-500 transition duration-150 ease-out hover:bg-[#c93737]/20 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
