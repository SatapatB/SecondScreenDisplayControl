import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  LayoutList,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  MediaItem,
  MediamtxPathStatus,
  MediamtxStatus,
  StudioSource,
} from '../../types/studio';
import {
  applyMediaLoopMode,
  extractDroppedMediaFiles,
  resolveMediaLoopMode,
} from '../../utils/mediaUrl';
import { MediaThumbnail } from '../MediaThumbnail';

interface InspectorPanelProps {
  selectedSource: StudioSource | null;
  onUpdateSource: (source: StudioSource) => void;
  onRefreshSource: (id: string) => void;
  onInteractBrowser: (source: StudioSource) => void;
  onNavigateBrowser: (source: StudioSource, url: string) => void;
  onBrowserBack: (id: string) => void;
  onBrowserForward: (id: string) => void;
}

const SOURCE_TYPE_LABELS: Record<StudioSource['type'], string> = {
  media: 'Media / Playlist',
  camera: 'Camera / HDMI',
  dshow: 'Analog AV / Crossbar',
  stream: 'Drone / มือถือ RTMP',
  desktop: 'Window / Screen',
  browser: 'Web Browser',
  timer: 'Timer',
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedSource,
  onUpdateSource,
  onRefreshSource,
  onInteractBrowser,
  onNavigateBrowser,
  onBrowserBack,
  onBrowserForward,
}) => {
  const [playlistView, setPlaylistView] = useState<'list' | 'grid'>('list');
  const [isDraggingPlaylist, setIsDraggingPlaylist] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [mtxStatus, setMtxStatus] = useState<MediamtxStatus | null>(null);
  const [mtxPathStatus, setMtxPathStatus] = useState<MediamtxPathStatus | null>(null);
  const [mtxEpIdx, setMtxEpIdx] = useState(0);
  const [copiedStreamKey, setCopiedStreamKey] = useState<string | null>(null);

  useEffect(() => {
    if (selectedSource?.type === 'browser') {
      setUrlDraft(selectedSource.browser?.url ?? '');
    }
  }, [selectedSource?.id, selectedSource?.browser?.url]);

  useEffect(() => {
    if (selectedSource?.type !== 'stream') return;
    const streamPath = selectedSource.stream?.streamPath || 'dji';
    let cancelled = false;

    const load = async () => {
      try {
        const [st, pst] = await Promise.all([
          window.ledApi.ensureMediamtx(streamPath),
          window.ledApi.getMediamtxPathStatus(streamPath),
        ]);
        if (cancelled) return;
        setMtxStatus(st);
        setMtxPathStatus(pst);
        setMtxEpIdx((prev) =>
          st.endpoints.length > 0 ? Math.min(prev, st.endpoints.length - 1) : 0
        );
      } catch {
        // ignore
      }
    };

    void load();
    const timer = window.setInterval(() => {
      void window.ledApi.getMediamtxPathStatus(streamPath).then((pst) => {
        if (!cancelled) setMtxPathStatus(pst);
      });
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedSource?.id, selectedSource?.type, selectedSource?.stream?.streamPath]);

  if (!selectedSource) {
    return (
      <aside className="bento-tile flex min-h-0 w-full flex-1 flex-col items-center justify-center rounded-2xl p-6 text-xs text-[var(--text-secondary)]">
        เลือก Source จากฝั่งซ้ายเพื่อดู Playlist และตั้งค่า
      </aside>
    );
  }

  const volPercent = selectedSource.muted ? 0 : Math.round(selectedSource.volume * 100);

  return (
    <aside className="bento-tile flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl">
      {/* Compact Header: Selected Source + Inline Source Volume Mixer Fader */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-control)] text-[var(--text-secondary)]">
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <h2
            className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]"
            title={selectedSource.name}
          >
            {selectedSource.name}
          </h2>
          <span className="shrink-0 rounded-md bg-[var(--bg-control)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
            {SOURCE_TYPE_LABELS[selectedSource.type]}
          </span>
        </div>

        {selectedSource.type !== 'timer' ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-pressed={selectedSource.muted}
              aria-label={selectedSource.muted ? 'เปิดเสียง Source' : 'ปิดเสียง Source'}
              title={selectedSource.muted ? 'เปิดเสียง Source' : 'ปิดเสียง Source'}
              onClick={() =>
                onUpdateSource({
                  ...selectedSource,
                  muted: !selectedSource.muted,
                })
              }
              className={`bento-focus cursor-pointer rounded-lg p-1 transition ${
                selectedSource.muted
                  ? 'bg-[#cf3636]/20 text-[#cf3636]'
                  : 'bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              {selectedSource.muted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <input
              type="range"
              aria-label="ระดับเสียง Source"
              min={0}
              max={1}
              step={0.05}
              value={selectedSource.muted ? 0 : selectedSource.volume}
              onChange={(e) => {
                const nextVol = Number(e.target.value);
                onUpdateSource({
                  ...selectedSource,
                  volume: nextVol,
                  muted: nextVol === 0,
                });
              }}
              style={{
                background: `linear-gradient(to right, ${
                  selectedSource.muted ? '#cf3636' : 'var(--accent)'
                } ${volPercent}%, var(--fader-track) ${volPercent}%)`,
              }}
              className="mixer-fader bento-focus w-20 cursor-pointer"
            />
            <span className="w-8 text-right text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
              {selectedSource.muted ? 'Mute' : `${volPercent}%`}
            </span>
          </div>
        ) : null}
      </div>

      {/* Main Content Area */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3.5">
        {/* BROWSER SOURCE */}
        {selectedSource.type === 'browser' && selectedSource.browser ? (
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              ควบคุมหน้าเว็บ / YouTube
            </div>
            <button
              type="button"
              onClick={() => onInteractBrowser(selectedSource)}
              className="bento-focus flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--cta-bg)] py-2.5 text-xs font-semibold text-[var(--cta-fg)] transition duration-150 ease-out hover:bg-[var(--cta-hover)]"
            >
              <MousePointerClick className="h-4 w-4" aria-hidden="true" />
              <span>เปิดหน้าต่างควบคุมเว็บ (Interact)</span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onBrowserBack(selectedSource.id)}
                className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => onBrowserForward(selectedSource.id)}
                className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
              >
                <span>Fwd</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onRefreshSource(selectedSource.id)}
                className="bento-focus flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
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
                className="bento-focus min-w-0 flex-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => onNavigateBrowser(selectedSource, urlDraft)}
                className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
              >
                ไป
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              กดปุ่มเต็มจอในวิดีโอ (หรือกด F บน YouTube) เพื่อขยายเต็มเฉพาะกรอบ Source โดยไม่เต็มจอคอมพิวเตอร์ • กด Esc เพื่อออก
            </p>
          </div>
        ) : null}

        {/* MEDIA PLAYLIST SOURCE */}
        {selectedSource.type === 'media' && selectedSource.media ? (
          (() => {
            const media = selectedSource.media;
            const totalItems = media.items.length;
            const safeCurrentIdx = totalItems > 0 ? media.currentIndex % totalItems : 0;
            const activeItem = totalItems > 0 ? media.items[safeCurrentIdx] : undefined;
            const currentLoop = resolveMediaLoopMode(media);

            const appendMediaItems = (newItems: MediaItem[]) => {
              if (newItems.length === 0) return;
              onUpdateSource({
                ...selectedSource,
                media: {
                  ...media,
                  items: [...media.items, ...newItems],
                },
              });
            };

            const handlePickPlaylistFiles = async () => {
              const picked = await window.ledApi.pickMediaFiles();
              if (picked.length === 0) return;
              const newItems: MediaItem[] = picked.map((p, idx) => ({
                id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                path: p.path,
                name: p.name,
                kind: p.kind,
              }));
              appendMediaItems(newItems);
            };

            const handleMovePlaylistItem = (index: number, dir: -1 | 1) => {
              const nextIdx = index + dir;
              if (nextIdx < 0 || nextIdx >= totalItems) return;
              const copy = [...media.items];
              const [moved] = copy.splice(index, 1);
              copy.splice(nextIdx, 0, moved);

              let updatedCurrent = safeCurrentIdx;
              if (safeCurrentIdx === index) {
                updatedCurrent = nextIdx;
              } else if (safeCurrentIdx === nextIdx) {
                updatedCurrent = index;
              }

              onUpdateSource({
                ...selectedSource,
                media: {
                  ...media,
                  items: copy,
                  currentIndex: updatedCurrent,
                },
              });
            };

            const handleDeletePlaylistItem = (index: number) => {
              const copy = media.items.filter((_, idx) => idx !== index);
              let updatedCurrent = safeCurrentIdx;
              if (copy.length === 0) {
                updatedCurrent = 0;
              } else if (index < safeCurrentIdx) {
                updatedCurrent = safeCurrentIdx - 1;
              } else if (safeCurrentIdx >= copy.length) {
                updatedCurrent = copy.length - 1;
              }
              onUpdateSource({
                ...selectedSource,
                media: {
                  ...media,
                  items: copy,
                  currentIndex: updatedCurrent,
                },
              });
            };

            return (
              <div
                onDragOver={(e) => {
                  if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'copy';
                    if (!isDraggingPlaylist) setIsDraggingPlaylist(true);
                  }
                }}
                onDragLeave={() => {
                  if (isDraggingPlaylist) setIsDraggingPlaylist(false);
                }}
                onDrop={(e) => {
                  if (!e.dataTransfer?.files?.length) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setIsDraggingPlaylist(false);
                  const dropped = extractDroppedMediaFiles(e.dataTransfer.files);
                  if (dropped.length === 0) return;
                  const newItems: MediaItem[] = dropped.map((p, idx) => ({
                    id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                    path: p.path,
                    name: p.name,
                    kind: p.kind,
                  }));
                  appendMediaItems(newItems);
                }}
                className={`flex min-h-0 flex-1 flex-col gap-2.5 transition ${
                  isDraggingPlaylist ? 'rounded-xl ring-2 ring-[var(--accent)]' : ''
                }`}
              >
                {/* Compact Transport + Loop Control Block */}
                <div className="shrink-0 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--text-primary)]"
                      title={activeItem?.name}
                    >
                      {activeItem?.name ?? 'ยังไม่มีไฟล์ใน Playlist'}
                    </span>
                    <span className="shrink-0 rounded-md bg-[var(--bg-control)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
                      {totalItems > 0 ? `${safeCurrentIdx + 1} / ${totalItems}` : '0 / 0'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={totalItems <= 1}
                        onClick={() => {
                          if (totalItems === 0) return;
                          const prevIdx = (safeCurrentIdx - 1 + totalItems) % totalItems;
                          onUpdateSource({
                            ...selectedSource,
                            media: { ...media, currentIndex: prevIdx },
                          });
                        }}
                        title="ไฟล์ก่อนหน้า"
                        className="bento-focus flex cursor-pointer items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-40"
                      >
                        <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={totalItems === 0}
                        onClick={() =>
                          onUpdateSource({
                            ...selectedSource,
                            media: { ...media, isPlaying: !media.isPlaying },
                          })
                        }
                        className="bento-focus flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--cta-bg)] px-3 py-1.5 text-[11px] font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)] disabled:opacity-40"
                      >
                        {media.isPlaying ? (
                          <>
                            <Pause className="h-3 w-3" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" aria-hidden="true" />
                            <span>Play</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={totalItems <= 1}
                        onClick={() => {
                          if (totalItems === 0) return;
                          const nextIdx = (safeCurrentIdx + 1) % totalItems;
                          onUpdateSource({
                            ...selectedSource,
                            media: { ...media, currentIndex: nextIdx },
                          });
                        }}
                        title="ไฟล์ถัดไป"
                        className="bento-focus flex cursor-pointer items-center justify-center rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-40"
                      >
                        <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {/* 3-Mode Loop Segmented */}
                    <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
                      <button
                        type="button"
                        aria-pressed={currentLoop === 'one'}
                        onClick={() =>
                          onUpdateSource({
                            ...selectedSource,
                            media: applyMediaLoopMode(media, 'one'),
                          })
                        }
                        className={`bento-focus flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium transition ${
                          currentLoop === 'one'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Repeat1 className="h-3 w-3" aria-hidden="true" />
                        <span>วนคลิปนี้</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={currentLoop === 'all'}
                        onClick={() =>
                          onUpdateSource({
                            ...selectedSource,
                            media: applyMediaLoopMode(media, 'all'),
                          })
                        }
                        className={`bento-focus flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium transition ${
                          currentLoop === 'all'
                            ? 'bg-[var(--output-on-bg)] text-[var(--output-on-text)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Repeat className="h-3 w-3" aria-hidden="true" />
                        <span>วนทั้งหมด</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={currentLoop === 'off'}
                        onClick={() =>
                          onUpdateSource({
                            ...selectedSource,
                            media: applyMediaLoopMode(media, 'off'),
                          })
                        }
                        className={`bento-focus cursor-pointer rounded-md px-2 py-1 text-[10px] font-medium transition ${
                          currentLoop === 'off'
                            ? 'bg-[var(--bg-control)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        ไม่วน
                      </button>
                    </div>
                  </div>
                </div>

                {/* Playlist Toolbar */}
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    รายการใน Playlist ({totalItems})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handlePickPlaylistFiles()}
                      className="bento-focus flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-control-hover)]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>เพิ่มไฟล์</span>
                    </button>

                    <div
                      role="group"
                      aria-label="มุมมอง Playlist"
                      className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5"
                    >
                      <button
                        type="button"
                        aria-pressed={playlistView === 'list'}
                        title="มุมมองรายการ"
                        onClick={() => setPlaylistView('list')}
                        className={`bento-focus cursor-pointer rounded-lg p-1 transition ${
                          playlistView === 'list'
                            ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-pressed={playlistView === 'grid'}
                        title="มุมมองตารางรูปภาพ"
                        onClick={() => setPlaylistView('grid')}
                        className={`bento-focus cursor-pointer rounded-lg p-1 transition ${
                          playlistView === 'grid'
                            ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Tall Scrollable Visual Playlist Items */}
                {totalItems === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--border-control)] py-8 text-center text-xs text-[var(--text-secondary)]">
                    ลากไฟล์วิดีโอ/รูปภาพมาวางที่นี่ หรือกด &ldquo;+ เพิ่มไฟล์&rdquo;
                  </div>
                ) : playlistView === 'list' ? (
                  <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
                    {media.items.map((item, idx) => {
                      const active = idx === safeCurrentIdx;
                      return (
                        <div
                          key={item.id}
                          className={`group flex items-center gap-2.5 rounded-xl border p-2 transition duration-150 ease-out ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-control)] hover:bg-[var(--bg-card-hover)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSource({
                                ...selectedSource,
                                media: {
                                  ...media,
                                  currentIndex: idx,
                                  isPlaying: true,
                                },
                              })
                            }
                            className="bento-focus flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg text-left"
                          >
                            <div className="relative h-10 w-[72px] shrink-0 overflow-hidden rounded-lg bg-black ring-1 ring-black/15">
                              <MediaThumbnail
                                path={item.path}
                                kind={item.kind}
                                alt={item.name}
                                className="h-full w-full"
                              />
                              <span className="absolute left-1 top-1 rounded bg-black/80 px-1 text-[9px] font-semibold tabular-nums text-white">
                                {idx + 1}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div
                                className={`truncate text-xs ${
                                  active
                                    ? 'font-semibold text-[var(--text-primary)]'
                                    : 'font-medium text-[var(--text-primary)]'
                                }`}
                                title={item.name}
                              >
                                {item.name}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                                <span className="inline-flex items-center gap-1 uppercase text-[var(--text-muted)]">
                                  {item.kind === 'video' ? (
                                    <Film className="h-2.5 w-2.5" aria-hidden="true" />
                                  ) : (
                                    <ImageIcon className="h-2.5 w-2.5" aria-hidden="true" />
                                  )}
                                  {item.kind}
                                </span>
                                {active ? (
                                  <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent-fg)]">
                                    กำลังเล่น
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              title="เลื่อนขึ้น"
                              aria-label={`เลื่อน ${item.name} ขึ้น`}
                              onClick={() => handleMovePlaylistItem(idx, -1)}
                              className="bento-focus cursor-pointer rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:opacity-25"
                            >
                              <ArrowUp className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === totalItems - 1}
                              title="เลื่อนลง"
                              aria-label={`เลื่อน ${item.name} ลง`}
                              onClick={() => handleMovePlaylistItem(idx, 1)}
                              className="bento-focus cursor-pointer rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)] disabled:opacity-25"
                            >
                              <ArrowDown className="h-3 w-3" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title="ลบออกจาก Playlist"
                              aria-label={`ลบ ${item.name}`}
                              onClick={() => handleDeletePlaylistItem(idx)}
                              className="bento-focus cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[#cf3636]/20 hover:text-[#cf3636]"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pr-1">
                    {media.items.map((item, idx) => {
                      const active = idx === safeCurrentIdx;
                      return (
                        <div
                          key={item.id}
                          className={`group relative flex flex-col overflow-hidden rounded-xl border transition duration-150 ease-out ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-control)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateSource({
                                ...selectedSource,
                                media: {
                                  ...media,
                                  currentIndex: idx,
                                  isPlaying: true,
                                },
                              })
                            }
                            className="bento-focus flex flex-1 cursor-pointer flex-col text-left"
                          >
                            <div className="relative aspect-video w-full bg-black">
                              <MediaThumbnail
                                path={item.path}
                                kind={item.kind}
                                alt={item.name}
                                className="h-full w-full"
                              />
                              <span className="absolute left-1.5 top-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                                {idx + 1}
                              </span>
                              {active ? (
                                <span className="absolute bottom-1.5 left-1.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent-fg)]">
                                  กำลังเล่น
                                </span>
                              ) : null}
                            </div>
                            <div className="p-2">
                              <div
                                className="truncate text-[11px] font-medium text-[var(--text-primary)]"
                                title={item.name}
                              >
                                {item.name}
                              </div>
                              <div className="text-[10px] uppercase text-[var(--text-muted)]">
                                {item.kind}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            title="ลบออกจาก Playlist"
                            aria-label={`ลบ ${item.name}`}
                            onClick={() => handleDeletePlaylistItem(idx)}
                            className="bento-focus absolute right-1.5 top-1.5 cursor-pointer rounded-md bg-black/75 p-1 text-white opacity-0 transition hover:bg-[#cf3636] group-hover:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()
        ) : null}

        {/* DSHOW / ANALOG AV SOURCE */}
        {selectedSource.type === 'dshow' && selectedSource.dshow ? (
          <div className="space-y-3 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                ตั้งค่า Analog AV / Crossbar
              </span>
              <button
                type="button"
                onClick={() => onRefreshSource(selectedSource.id)}
                className="bento-focus flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>รีเฟรช</span>
              </button>
            </div>

            <div className="truncate text-xs text-[var(--text-secondary)]">
              อุปกรณ์: {selectedSource.dshow.deviceName || 'ยังไม่เลือก'}
            </div>

            <div>
              <div className="mb-1.5 text-xs text-[var(--text-secondary)]">
                ช่องสัญญาณ (Crossbar Pin)
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { pin: 1, label: 'Composite (Pin 1)' },
                    { pin: 2, label: 'S-Video (Pin 2)' },
                    { pin: 0, label: 'Tuner (Pin 0)' },
                    { pin: -1, label: 'อัตโนมัติ' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.pin}
                    type="button"
                    onClick={() =>
                      onUpdateSource({
                        ...selectedSource,
                        dshow: {
                          ...selectedSource.dshow!,
                          crossbarPin: opt.pin,
                        },
                      })
                    }
                    className={`bento-focus cursor-pointer rounded-xl border py-2 text-xs font-medium transition ${
                      selectedSource.dshow!.crossbarPin === opt.pin
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'pal', label: 'PAL' },
                  { id: 'ntsc', label: 'NTSC' },
                ] as const
              ).map((std) => (
                <button
                  key={std.id}
                  type="button"
                  onClick={() =>
                    onUpdateSource({
                      ...selectedSource,
                      dshow: {
                        ...selectedSource.dshow!,
                        videoStandard: std.id,
                      },
                    })
                  }
                  className={`bento-focus cursor-pointer rounded-xl border py-1.5 text-xs font-medium transition ${
                    selectedSource.dshow!.videoStandard === std.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
                  }`}
                >
                  {std.label}
                </button>
              ))}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={selectedSource.dshow.deinterlace}
                onChange={(e) =>
                  onUpdateSource({
                    ...selectedSource,
                    dshow: {
                      ...selectedSource.dshow!,
                      deinterlace: e.target.checked,
                    },
                  })
                }
                className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
              />
              <span>ลดเส้นลายภาพ (Deinterlace)</span>
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  void window.ledApi.openDshowDialog(
                    selectedSource.id,
                    selectedSource.dshow!.deviceName,
                    'crossbar'
                  )
                }
                className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
              >
                หน้าต่าง Crossbar
              </button>
              <button
                type="button"
                onClick={() =>
                  void window.ledApi.openDshowDialog(
                    selectedSource.id,
                    selectedSource.dshow!.deviceName,
                    'video'
                  )
                }
                className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
              >
                ตั้งค่า PAL/NTSC
              </button>
            </div>
          </div>
        ) : null}

        {/* STREAM (MEDIAMTX RTMP / SRT) INSPECTOR */}
        {selectedSource.type === 'stream' && selectedSource.stream ? (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span className="font-semibold text-[var(--text-primary)]">
                  MediaMTX RTMP / SRT
                </span>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                  mtxPathStatus?.ready
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'bg-[var(--bg-control)] text-[var(--text-secondary)]'
                }`}
              >
                {mtxPathStatus?.ready ? 'กำลังรับภาพสด' : 'รอสัญญาณเข้า'}
              </span>
            </div>

            {mtxStatus?.error ? (
              <div className="rounded-xl border border-[#cf3636]/40 bg-[#cf3636]/10 p-2.5 text-[11px] text-[#cf3636]">
                {mtxStatus.error}
              </div>
            ) : null}

            {mtxStatus && mtxStatus.endpoints.length > 0 ? (
              <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3">
                <div className="flex flex-wrap gap-1">
                  {mtxStatus.endpoints.map((ep, idx) => (
                    <button
                      key={ep.address}
                      type="button"
                      onClick={() => setMtxEpIdx(idx)}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] transition ${
                        idx === mtxEpIdx
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-medium text-[var(--accent-text)]'
                          : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {ep.name}
                    </button>
                  ))}
                </div>

                {(() => {
                  const activeEp = mtxStatus.endpoints[mtxEpIdx] ?? mtxStatus.endpoints[0];
                  if (!activeEp) return null;
                  return (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-1.5">
                        <code className="min-w-0 flex-1 truncate rounded-lg bg-[var(--bg-surface)] px-2 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">
                          {activeEp.rtmpUrl}
                        </code>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(activeEp.rtmpUrl);
                              setCopiedStreamKey('rtmp');
                              window.setTimeout(() => setCopiedStreamKey(null), 1600);
                            } catch {
                              // ignore
                            }
                          }}
                          className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--cta-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
                        >
                          {copiedStreamKey === 'rtmp' ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedStreamKey === 'rtmp' ? 'แล้ว' : 'คัดลอก'}</span>
                        </button>
                      </div>

                      {activeEp.qrDataUrl ? (
                        <div className="flex items-center gap-3">
                          <div className="shrink-0 rounded-lg bg-white p-1.5">
                            <img src={activeEp.qrDataUrl} alt="QR RTMP" className="h-24 w-24" />
                          </div>
                          <div className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                            <div className="font-medium text-[var(--text-primary)]">
                              สแกน QR เพื่อก๊อปลิงก์ลงมือถือ
                            </div>
                            <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
                              DJI GO 4 → Live Broadcast → Custom RTMP หรือแอป Larix / PRISM Live
                            </p>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => onRefreshSource(selectedSource.id)}
              className="bento-focus flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>เชื่อมต่อสัญญาณภาพใหม่</span>
            </button>
          </div>
        ) : null}

        {/* CAMERA / DESKTOP / TIMER SUMMARY */}
        {(selectedSource.type === 'camera' ||
          selectedSource.type === 'desktop' ||
          selectedSource.type === 'timer') && (
          <div className="space-y-3 text-xs text-[var(--text-secondary)]">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3.5">
              <div className="font-semibold text-[var(--text-primary)]">ข้อมูล Source</div>
              <div className="mt-1.5 text-[var(--text-secondary)]">
                {selectedSource.type === 'camera' &&
                  `อุปกรณ์กล้อง: ${selectedSource.camera?.deviceLabel || 'Camera'}`}
                {selectedSource.type === 'desktop' &&
                  `หน้าต่างที่จับภาพ: ${selectedSource.desktop?.sourceName || 'Window/Screen'}`}
                {selectedSource.type === 'timer' &&
                  'ตัวจับเวลาเต็มจอ — ควบคุมการเริ่ม/หยุดและตั้งเวลาได้ที่แผง Timer คอลัมน์กลาง'}
              </div>
              {(selectedSource.type === 'camera' || selectedSource.type === 'desktop') && (
                <button
                  type="button"
                  onClick={() => onRefreshSource(selectedSource.id)}
                  className="bento-focus mt-3 flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>รีเฟรชสัญญาณภาพ</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
