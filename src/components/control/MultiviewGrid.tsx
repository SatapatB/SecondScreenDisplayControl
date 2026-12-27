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
  Radio,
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
  stream: { label: 'RTMP Live', icon: <Radio className="h-3 w-3" aria-hidden="true" /> },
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
      className={`bento-tile relative flex min-h-0 flex-1 flex-col rounded-2xl p-3.5 transition duration-150 ease-out ${
        isDraggingGrid ? 'ring-2 ring-[var(--accent)]' : ''
      }`}
    >
      {isDraggingGrid ? (
        <div className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-canvas)]/90 text-center backdrop-blur-sm">
          <Upload className="h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {dragTargetSourceId
              ? 'วางเพื่อเพิ่มไฟล์ลงใน Playlist นี้'
              : 'วางไฟล์รูปภาพหรือวิดีโอที่นี่เพื่อสร้าง Source ใหม่'}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            รองรับ MP4, MOV, WebM, PNG, JPG, GIF
          </p>
        </div>
      ) : null}
      {/* Header Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Input Sources
          </h2>
          <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
            ({sources.length})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Card Size Control */}
          <div
            className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2 py-1"
            title="ปรับขนาดการ์ด Source"
          >
            <button
              type="button"
              aria-label="ย่อขนาดจอ Source"
              title="ย่อขนาดจอ Source"
              onClick={() => onChangeCardWidthPx(Math.max(120, cardWidthPx - 25))}
              className="bento-focus cursor-pointer rounded p-0.5 text-[var(--text-secondary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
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
              className="bento-focus h-1 w-14 cursor-pointer accent-[var(--accent)] sm:w-16"
            />
            <button
              type="button"
              aria-label="ขยายขนาดจอ Source"
              title="ขยายขนาดจอ Source"
              onClick={() => onChangeCardWidthPx(Math.min(360, cardWidthPx + 25))}
              className="bento-focus cursor-pointer rounded p-0.5 text-[var(--text-secondary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="ค้นหา Source"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="ค้นหา..."
              className="bento-focus w-28 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-1.5 pl-8 pr-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] sm:w-32"
            />
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="bento-focus flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เพิ่ม</span>
          </button>
        </div>
      </div>

      {/* Sources Grid */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {sources.length === 0 ? (
          <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-control)] py-10 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              ไม่พบ Source ที่ตรงกับการค้นหา
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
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

              let borderClass =
                'border-[var(--border-subtle)] hover:border-[var(--border-control)]';
              if (dragTargetSourceId === source.id) {
                borderClass = 'border-[var(--accent)] ring-2 ring-[var(--accent)]/50';
              } else if (isLive) {
                borderClass = 'border-[#cf3636] ring-1 ring-[#cf3636]/45';
              } else if (isPreview) {
                borderClass = 'border-[var(--accent)] ring-1 ring-[var(--accent)]/45';
              } else if (isSelected) {
                borderClass = 'border-[var(--accent)]';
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
                  className={`flex flex-col overflow-hidden rounded-xl border bg-[var(--bg-card)] transition duration-150 ease-out ${borderClass}`}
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
                          <span className="rounded-md bg-[var(--cta-bg)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--cta-fg)]">
                            PVW
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  {/* Card Footer */}
                  <div
                    className={`flex items-center justify-between gap-1.5 border-t border-[var(--border-subtle)] ${
                      cardWidthPx <= 200 ? 'px-2 py-1.5' : 'px-3 py-2'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onActivateSource(source.id)}
                      className="bento-focus min-w-0 flex-1 cursor-pointer rounded text-left"
                    >
                      <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                        {source.name}
                      </div>
                      {cardWidthPx > 200 ? (
                        <div className="truncate text-[11px] text-[var(--text-secondary)]">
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
                          {source.type === 'stream' &&
                            `RTMP /${source.stream?.streamPath || 'dji'}`}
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
                          className="bento-focus flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-[10px] font-medium text-[var(--text-primary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)]"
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
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                  : isAll
                                  ? 'bg-[var(--output-on-bg)] text-[var(--output-on-text)]'
                                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]'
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
                              ? 'bg-[#cf3636]/20 text-[#cf3636]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]'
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
                        source.type === 'stream' ||
                        source.type === 'desktop' ||
                        source.type === 'browser') && (
                        <button
                          type="button"
                          aria-label={`รีเฟรช ${source.name}`}
                          title="รีเฟรชสัญญาณ"
                          onClick={() => onRefreshSource(source.id)}
                          className="bento-focus cursor-pointer rounded-lg p-1.5 text-[var(--text-secondary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        aria-label={`แก้ไข ${source.name}`}
                        title="แก้ไข Source"
                        onClick={() => onSelectSourceForEdit(source)}
                        className="bento-focus cursor-pointer rounded-lg p-1.5 text-[var(--text-secondary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {allSourcesCount > 1 ? (
                        <button
                          type="button"
                          aria-label={`ลบ ${source.name}`}
                          title="ลบ Source"
                          onClick={() => onDeleteSource(source.id)}
                          className="bento-focus ml-1 cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] transition duration-150 ease-out hover:bg-[#cf3636]/20 hover:text-[#cf3636]"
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
