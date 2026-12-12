import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Clock,
  Film,
  Globe,
  Monitor,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DesktopSourceInfo,
  MediaItem,
  MediaLoopMode,
  SourceType,
  StudioSource,
} from '../../types/studio';
import { extractDroppedMediaFiles, resolveMediaLoopMode } from '../../utils/mediaUrl';
import { MediaThumbnail } from '../MediaThumbnail';

interface AddEditSourceModalProps {
  isOpen: boolean;
  editingSource: StudioSource | null;
  onClose: () => void;
  onSave: (source: StudioSource) => void;
}

const SOURCE_TYPES: { type: SourceType; label: string; desc: string; icon: React.ReactNode }[] = [
  {
    type: 'media',
    label: 'Media / Playlist',
    desc: 'วิดีโอ MP4, MOV และรูปภาพวนซ้ำ',
    icon: <Film className="h-4 w-4" />,
  },
  {
    type: 'camera',
    label: 'Camera / HDMI Card',
    desc: 'กล้องเว็บแคม หรือ Capture Card',
    icon: <Camera className="h-4 w-4" />,
  },
  {
    type: 'desktop',
    label: 'Window / Screen',
    desc: 'จับภาพหน้าต่างโปรแกรม หรือหน้าจอ',
    icon: <Monitor className="h-4 w-4" />,
  },
  {
    type: 'browser',
    label: 'Browser / Web URL',
    desc: 'หน้าเว็บ YouTube, Dashboard, HTML',
    icon: <Globe className="h-4 w-4" />,
  },
  {
    type: 'timer',
    label: 'Countdown Timer',
    desc: 'ระบบนับถอยหลังเต็มจอ LED',
    icon: <Clock className="h-4 w-4" />,
  },
];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const AddEditSourceModal: React.FC<AddEditSourceModalProps> = ({
  isOpen,
  editingSource,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<SourceType>('media');
  const [name, setName] = useState('');

  // Media fields
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [loopMode, setLoopMode] = useState<MediaLoopMode>('all');
  const [imageDurationSec, setImageDurationSec] = useState(8);

  // Camera fields
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState('');
  const [cameraLabel, setCameraLabel] = useState('');

  // Desktop fields
  const [desktopSources, setDesktopSources] = useState<DesktopSourceInfo[]>([]);
  const [desktopId, setDesktopId] = useState('');
  const [desktopName, setDesktopName] = useState('');
  const [desktopKind, setDesktopKind] = useState<'screen' | 'window'>('window');
  const [loadingDesktop, setLoadingDesktop] = useState(false);

  // Browser fields
  const [url, setUrl] = useState('https://');
  const [zoomFactor, setZoomFactor] = useState(1);

  // Timer fields
  const [timerBg, setTimerBg] = useState('#000000');
  const [timerLabel, setTimerLabel] = useState('');

  const refreshCameras = async () => {
    try {
      // Request permission briefly if labels are hidden
      const devices = await navigator.mediaDevices.enumerateDevices();
      let videoInputs = devices.filter((d) => d.kind === 'videoinput');
      if (videoInputs.length > 0 && videoInputs.every((d) => !d.label)) {
        try {
          const temp = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          temp.getTracks().forEach((t) => t.stop());
          const updated = await navigator.mediaDevices.enumerateDevices();
          videoInputs = updated.filter((d) => d.kind === 'videoinput');
        } catch {
          // Ignore permission denial
        }
      }
      setCameras(videoInputs);
      if (!cameraId && videoInputs[0]) {
        setCameraId(videoInputs[0].deviceId);
        setCameraLabel(videoInputs[0].label || 'Camera 1');
      }
    } catch {
      setCameras([]);
    }
  };

  const refreshDesktopSources = async () => {
    setLoadingDesktop(true);
    try {
      const list = await window.ledApi.listDesktopSources();
      setDesktopSources(list);
      if (!desktopId && list[0]) {
        setDesktopId(list[0].id);
        setDesktopName(list[0].name);
        setDesktopKind(list[0].kind);
      }
    } finally {
      setLoadingDesktop(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    if (editingSource) {
      setType(editingSource.type);
      setName(editingSource.name);
      setMediaItems(editingSource.media?.items ?? []);
      setLoopMode(resolveMediaLoopMode(editingSource.media));
      setImageDurationSec(editingSource.media?.imageDurationSec ?? 8);
      setCameraId(editingSource.camera?.deviceId ?? '');
      setCameraLabel(editingSource.camera?.deviceLabel ?? '');
      setDesktopId(editingSource.desktop?.desktopSourceId ?? '');
      setDesktopName(editingSource.desktop?.sourceName ?? '');
      setDesktopKind(editingSource.desktop?.kind ?? 'window');
      setUrl(editingSource.browser?.url ?? 'https://');
      setZoomFactor(editingSource.browser?.zoomFactor ?? 1);
      setTimerBg(editingSource.timerConfig?.backgroundColor ?? '#000000');
      setTimerLabel(editingSource.timerConfig?.label ?? '');
    } else {
      setType('media');
      setName('');
      setMediaItems([]);
      setLoopMode('all');
      setImageDurationSec(8);
      setCameraId('');
      setCameraLabel('');
      setDesktopId('');
      setDesktopName('');
      setDesktopKind('window');
      setUrl('https://');
      setZoomFactor(1);
      setTimerBg('#000000');
      setTimerLabel('');
    }
  }, [isOpen, editingSource]);

  useEffect(() => {
    if (!isOpen) return;
    if (type === 'camera') {
      void refreshCameras();
    } else if (type === 'desktop') {
      void refreshDesktopSources();
    }
  }, [isOpen, type]);

  if (!isOpen) return null;

  const handlePickMedia = async () => {
    const picked = await window.ledApi.pickMediaFiles();
    if (picked.length === 0) return;
    const newItems: MediaItem[] = picked.map((p) => ({
      id: makeId('item'),
      path: p.path,
      name: p.name,
      kind: p.kind,
    }));
    setMediaItems((prev) => [...prev, ...newItems]);
    if (!name.trim() && picked[0]) {
      setName(picked.length === 1 ? picked[0].name : `Playlist (${picked.length} ไฟล์)`);
    }
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    const next = index + dir;
    if (next < 0 || next >= mediaItems.length) return;
    setMediaItems((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(index, 1);
      copy.splice(next, 0, removed);
      return copy;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    let finalName = name.trim();
    if (!finalName) {
      if (type === 'media') finalName = mediaItems[0]?.name ?? 'Media Playlist';
      else if (type === 'camera') finalName = cameraLabel || 'Camera Input';
      else if (type === 'desktop') finalName = desktopName || 'Screen Capture';
      else if (type === 'browser') finalName = 'Web Browser';
      else finalName = 'Countdown Timer';
    }

    let normalizedUrl = url.trim();
    if (type === 'browser' && normalizedUrl && !/^[a-zA-Z]+:\/\//.test(normalizedUrl)) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    const base: StudioSource = {
      id: editingSource?.id ?? makeId('src'),
      name: finalName,
      type,
      muted: editingSource?.muted ?? (type === 'timer'),
      volume: editingSource?.volume ?? 1,
    };

    if (type === 'media') {
      base.media = {
        items: mediaItems,
        currentIndex: Math.min(
          editingSource?.media?.currentIndex ?? 0,
          Math.max(0, mediaItems.length - 1)
        ),
        loop: loopMode !== 'off',
        autoAdvance: loopMode === 'all',
        loopMode,
        imageDurationSec: Math.max(2, imageDurationSec),
        isPlaying: editingSource?.media?.isPlaying ?? true,
      };
    } else if (type === 'camera') {
      base.camera = {
        deviceId: cameraId,
        deviceLabel: cameraLabel || 'Camera',
      };
    } else if (type === 'desktop') {
      base.desktop = {
        desktopSourceId: desktopId,
        sourceName: desktopName || 'Display',
        kind: desktopKind,
      };
    } else if (type === 'browser') {
      base.browser = {
        url: normalizedUrl,
        zoomFactor,
      };
    } else if (type === 'timer') {
      base.timerConfig = {
        backgroundColor: timerBg,
        label: timerLabel.trim(),
      };
    }

    onSave(base);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="bento-tile flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3.5">
          <h3 className="text-base font-semibold text-zinc-100">
            {editingSource ? 'แก้ไข Input Source' : 'เพิ่ม Input Source ใหม่'}
          </h3>
          <button
            type="button"
            aria-label="ปิดหน้าต่าง"
            onClick={onClose}
            className="bento-focus cursor-pointer rounded-lg p-1.5 text-zinc-400 transition duration-150 ease-out hover:bg-[#252830] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Source Type Picker */}
          {!editingSource ? (
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-zinc-400">
                ประเภทแหล่งสัญญาณ
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SOURCE_TYPES.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => setType(item.type)}
                    className={`bento-focus flex cursor-pointer flex-col items-start gap-1 rounded-xl border p-3 text-left transition duration-150 ease-out ${
                      type === item.type
                        ? 'border-[#3b6fd8] bg-[#252830] text-white'
                        : 'border-white/[0.07] bg-[#191b20] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {item.icon}
                      <span>{item.label}</span>
                    </div>
                    <span className="text-[11px] text-zinc-400">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Source Name */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
              ชื่อ Source (แสดงบนปุ่มสลับจอ)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น วิดีโอเปิดงาน, กล้องเวที, PowerPoint..."
              className="w-full rounded-lg border border-zinc-700 bg-[#0b0d12] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Type-specific settings */}
          {type === 'media' ? (
            <div
              onDragOver={(e) => {
                if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                }
              }}
              onDrop={(e) => {
                if (!e.dataTransfer?.files?.length) return;
                e.preventDefault();
                const dropped = extractDroppedMediaFiles(e.dataTransfer.files);
                if (dropped.length === 0) return;
                const newItems: MediaItem[] = dropped.map((p) => ({
                  id: makeId('item'),
                  path: p.path,
                  name: p.name,
                  kind: p.kind,
                }));
                setMediaItems((prev) => [...prev, ...newItems]);
                if (!name.trim() && dropped[0]) {
                  setName(
                    dropped.length === 1
                      ? dropped[0].name
                      : `Playlist (${dropped.length} ไฟล์)`
                  );
                }
              }}
              className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1017] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-200">
                  รายการไฟล์ใน Playlist ({mediaItems.length})
                </span>
                <button
                  type="button"
                  onClick={handlePickMedia}
                  className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>เลือกไฟล์วิดีโอ / รูปภาพ</span>
                </button>
              </div>

              {mediaItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-700 py-6 text-center text-xs text-zinc-400">
                  ลากไฟล์รูปภาพ / วิดีโอมาวางที่นี่ หรือกดปุ่ม &ldquo;เลือกไฟล์วิดีโอ / รูปภาพ&rdquo;
                </div>
              ) : (
                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {mediaItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2.5 rounded-lg border border-zinc-800 bg-[#141822] px-2.5 py-1.5"
                    >
                      <div className="relative h-9 w-16 shrink-0 overflow-hidden rounded-md bg-black ring-1 ring-white/10">
                        <MediaThumbnail
                          path={item.path}
                          kind={item.kind}
                          alt={item.name}
                          className="h-full w-full"
                        />
                        <span className="absolute left-1 top-1 rounded bg-black/80 px-1 text-[9px] font-semibold tabular-nums text-zinc-100">
                          {idx + 1}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-zinc-200">
                          {item.name}
                        </div>
                        <div className="truncate text-[10px] text-zinc-500">{item.path}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] uppercase text-zinc-400">
                          {item.kind}
                        </span>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-700"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-700"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMediaItems((prev) => prev.filter((x) => x.id !== item.id))
                          }
                          className="rounded p-1 text-zinc-400 hover:bg-red-500/20 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-zinc-300">
                <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#141519] p-0.5">
                  {(
                    [
                      { id: 'one', label: 'วนคลิปนี้' },
                      { id: 'all', label: 'วนทั้ง Playlist' },
                      { id: 'off', label: 'ไม่วน' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLoopMode(opt.id)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        loopMode === opt.id
                          ? 'bg-[#3b6fd8] text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span>เวลาแสดงภาพนิ่ง:</span>
                  <input
                    type="number"
                    min={2}
                    max={300}
                    value={imageDurationSec}
                    onChange={(e) => setImageDurationSec(Number(e.target.value) || 8)}
                    className="w-14 rounded border border-zinc-700 bg-[#0b0d12] px-2 py-1 text-center text-xs text-white"
                  />
                  <span>วินาที</span>
                </div>
              </div>
            </div>
          ) : null}

          {type === 'camera' ? (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1017] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-200">
                  เลือกกล้อง / Capture Card
                </span>
                <button
                  type="button"
                  onClick={() => void refreshCameras()}
                  className="flex items-center gap-1 rounded bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>รีเฟรช</span>
                </button>
              </div>
              {cameras.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  ไม่พบกล้องหรือ Capture Card ที่เชื่อมต่ออยู่
                </p>
              ) : (
                <select
                  value={cameraId}
                  onChange={(e) => {
                    const selected = cameras.find((c) => c.deviceId === e.target.value);
                    setCameraId(e.target.value);
                    setCameraLabel(selected?.label || 'Camera');
                  }}
                  className="w-full rounded-lg border border-zinc-700 bg-[#0b0d12] px-3 py-2 text-sm text-white"
                >
                  {cameras.map((cam, idx) => (
                    <option key={cam.deviceId} value={cam.deviceId}>
                      {cam.label || `Camera Device ${idx + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : null}

          {type === 'desktop' ? (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1017] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-200">
                  เลือกหน้าจอหรือหน้าต่างโปรแกรม
                </span>
                <button
                  type="button"
                  onClick={() => void refreshDesktopSources()}
                  className="flex items-center gap-1 rounded bg-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingDesktop ? 'animate-spin' : ''}`} />
                  <span>รีเฟรช</span>
                </button>
              </div>
              <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                {desktopSources.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      setDesktopId(src.id);
                      setDesktopName(src.name);
                      setDesktopKind(src.kind);
                      if (!name.trim()) setName(src.name);
                    }}
                    className={`flex flex-col overflow-hidden rounded-lg border text-left transition ${
                      desktopId === src.id
                        ? 'border-blue-500 ring-2 ring-blue-500/40'
                        : 'border-zinc-800 bg-[#141822] hover:border-zinc-600'
                    }`}
                  >
                    <img
                      src={src.thumbnailDataUrl}
                      alt={src.name}
                      className="aspect-video w-full bg-black object-cover"
                    />
                    <div className="p-1.5">
                      <div className="truncate text-[11px] font-semibold text-zinc-200">
                        {src.name}
                      </div>
                      <div className="text-[10px] uppercase text-zinc-500">{src.kind}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {type === 'browser' ? (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1017] p-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  URL หน้าเว็บ
                </label>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/..."
                  className="w-full rounded-lg border border-zinc-700 bg-[#0b0d12] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-300">
                <span>Zoom ({Math.round(zoomFactor * 100)}%)</span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={zoomFactor}
                  onChange={(e) => setZoomFactor(Number(e.target.value))}
                  className="w-44 accent-blue-500"
                />
              </div>
            </div>
          ) : null}

          {type === 'timer' ? (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1017] p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  ข้อความหัวข้อด้านบนตัวเลข (ไม่ใส่ก็ได้)
                </label>
                <input
                  type="text"
                  value={timerLabel}
                  onChange={(e) => setTimerLabel(e.target.value)}
                  placeholder="เช่น เหลือเวลาการนำเสนอ / Break Time"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0b0d12] px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-zinc-300">สีพื้นหลังจอ LED</label>
                <input
                  type="color"
                  value={timerBg}
                  onChange={(e) => setTimerBg(e.target.value)}
                  className="h-8 w-12 cursor-pointer rounded border border-zinc-700 bg-transparent"
                />
                <span className="text-xs text-zinc-400">{timerBg}</span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="bento-focus cursor-pointer rounded-xl border border-white/[0.08] bg-[#1c1e24] px-4 py-2 text-xs font-medium text-zinc-200 transition duration-150 ease-out hover:bg-[#252830]"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="bento-focus cursor-pointer rounded-xl bg-[#3b6fd8] px-5 py-2 text-xs font-semibold text-white transition duration-150 ease-out hover:bg-[#4a7de3]"
          >
            บันทึก Source
          </button>
        </div>
      </form>
    </div>
  );
};
