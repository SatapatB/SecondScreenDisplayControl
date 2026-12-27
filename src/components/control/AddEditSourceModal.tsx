import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cable,
  Camera,
  Check,
  Clock,
  Copy,
  Film,
  Globe,
  Monitor,
  Plus,
  Radio,
  RefreshCw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DesktopSourceInfo,
  DshowDeviceInfo,
  MediaItem,
  MediaLoopMode,
  MediamtxStatus,
  SourceType,
  StudioSource,
} from '../../types/studio';
import { extractDroppedMediaFiles, resolveMediaLoopMode } from '../../utils/mediaUrl';
import { MediaThumbnail } from '../MediaThumbnail';

const ANALOG_CAPTURE_RE = /aver|polaris|volar|analog|ezmaker|tv\s*tuner|av\s*capture/i;
const CAPTURE_PRIORITY_RE =
  /aver|polaris|volar|analog|capture|ezmaker|elgato|blackmagic|magewell|usb\s*video/i;

function stripUsbVidPid(label: string): string {
  return label
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')
    .trim();
}

function isAnalogCaptureLabel(label: string): boolean {
  return ANALOG_CAPTURE_RE.test(label);
}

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
    type: 'dshow',
    label: 'Analog AV / DirectShow',
    desc: 'AVerMedia, การ์ด AV สายเหลือง (เลือก Composite ได้)',
    icon: <Cable className="h-4 w-4" />,
  },
  {
    type: 'stream',
    label: 'Drone / มือถือ (RTMP)',
    desc: 'DJI Mavic, กล้องมือถือ (Larix/PRISM) ผ่าน MediaMTX',
    icon: <Radio className="h-4 w-4" />,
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

  // DirectShow / Analog AV fields
  const [dshowDevices, setDshowDevices] = useState<DshowDeviceInfo[]>([]);
  const [dshowDeviceName, setDshowDeviceName] = useState('');
  const [dshowPin, setDshowPin] = useState<number>(-1);
  const [dshowStandard, setDshowStandard] = useState<'auto' | 'pal' | 'ntsc'>('auto');
  const [dshowDeinterlace, setDshowDeinterlace] = useState(true);
  const [loadingDshow, setLoadingDshow] = useState(false);
  const [dshowDialogBusy, setDshowDialogBusy] = useState(false);
  const [dshowDialogMsg, setDshowDialogMsg] = useState('');

  // MediaMTX / Drone / Phone RTMP fields
  const [streamPath, setStreamPath] = useState('dji');
  const [streamPreset, setStreamPreset] = useState<'dji' | 'phone' | 'custom'>('dji');
  const [mtxStatus, setMtxStatus] = useState<MediamtxStatus | null>(null);
  const [loadingMtx, setLoadingMtx] = useState(false);
  const [selectedEndpointIdx, setSelectedEndpointIdx] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const refreshMediamtx = async (targetPath: string) => {
    setLoadingMtx(true);
    try {
      const st = await window.ledApi.ensureMediamtx(targetPath || 'dji');
      setMtxStatus(st);
      setSelectedEndpointIdx((prev) =>
        st.endpoints.length > 0 ? Math.min(prev, st.endpoints.length - 1) : 0
      );
    } catch {
      setMtxStatus(null);
    } finally {
      setLoadingMtx(false);
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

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

  const refreshDshowDevices = async () => {
    setLoadingDshow(true);
    setDshowDialogMsg('');
    try {
      const [dshowList, mediaDevices] = await Promise.all([
        window.ledApi.listDshowDevices(),
        navigator.mediaDevices.enumerateDevices().catch(() => []),
      ]);

      const merged: DshowDeviceInfo[] = [];
      const seenLower = new Set<string>();

      for (const dev of dshowList) {
        const clean = stripUsbVidPid(dev.name);
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!seenLower.has(key)) {
          seenLower.add(key);
          merged.push({ ...dev, name: clean });
        }
      }

      for (const md of mediaDevices) {
        if (md.kind !== 'videoinput' || !md.label) continue;
        const clean = stripUsbVidPid(md.label);
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (!seenLower.has(key)) {
          seenLower.add(key);
          merged.push({ name: clean });
        }
      }

      const sorted = merged
        .map((dev, idx) => ({
          dev,
          idx,
          priority: CAPTURE_PRIORITY_RE.test(dev.name) ? 0 : 1,
        }))
        .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
        .map((entry) => entry.dev);

      setDshowDevices(sorted);
      if (!dshowDeviceName.trim() && sorted.length > 0) {
        const preferred =
          sorted.find((d) => CAPTURE_PRIORITY_RE.test(d.name)) ?? sorted[0];
        setDshowDeviceName(preferred.name);
      }
    } finally {
      setLoadingDshow(false);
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
      setDshowDeviceName(editingSource.dshow?.deviceName ?? '');
      setDshowPin(editingSource.dshow?.crossbarPin ?? -1);
      setDshowStandard(editingSource.dshow?.videoStandard ?? 'auto');
      setDshowDeinterlace(editingSource.dshow?.deinterlace ?? true);
      setDshowDialogMsg('');
      setStreamPath(editingSource.stream?.streamPath ?? 'dji');
      setStreamPreset(editingSource.stream?.preset ?? 'dji');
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
      setDshowDeviceName('');
      setDshowPin(-1);
      setDshowStandard('auto');
      setDshowDeinterlace(true);
      setDshowDialogMsg('');
      setStreamPath('dji');
      setStreamPreset('dji');
    }
  }, [isOpen, editingSource]);

  useEffect(() => {
    if (!isOpen) return;
    if (type === 'camera') {
      void refreshCameras();
    } else if (type === 'desktop') {
      void refreshDesktopSources();
    } else if (type === 'dshow') {
      void refreshDshowDevices();
    } else if (type === 'stream') {
      void refreshMediamtx(streamPath);
    }
  }, [isOpen, type, streamPath]);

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
      else if (type === 'dshow') finalName = dshowDeviceName || 'Analog AV Input';
      else if (type === 'stream') {
        const clean = streamPath.trim().replace(/^\/+|\/+$/g, '') || 'dji';
        finalName =
          streamPreset === 'dji'
            ? `DJI Drone (${clean})`
            : streamPreset === 'phone'
            ? `กล้องมือถือ (${clean})`
            : `RTMP Stream (${clean})`;
      }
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
    } else if (type === 'dshow') {
      base.dshow = {
        deviceName: dshowDeviceName.trim(),
        crossbarPin: dshowPin,
        videoStandard: dshowStandard,
        deinterlace: dshowDeinterlace,
      };
    } else if (type === 'stream') {
      const cleanPath =
        streamPath
          .trim()
          .replace(/^\/+|\/+$/g, '')
          .replace(/[^a-zA-Z0-9_\-/]/g, '') || 'dji';
      base.stream = {
        streamPath: cleanPath,
        preset: streamPreset,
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
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            {editingSource ? 'แก้ไข Input Source' : 'เพิ่ม Input Source ใหม่'}
          </h3>
          <button
            type="button"
            aria-label="ปิดหน้าต่าง"
            onClick={onClose}
            className="bento-focus cursor-pointer rounded-lg p-1.5 text-[var(--text-secondary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Source Type Picker */}
          {!editingSource ? (
            <div>
              <label className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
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
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-control)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      {item.icon}
                      <span>{item.label}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Source Name */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              ชื่อ Source (แสดงบนปุ่มสลับจอ)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น วิดีโอเปิดงาน, กล้องเวที, PowerPoint..."
              className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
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
              className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  รายการไฟล์ใน Playlist ({mediaItems.length})
                </span>
                <button
                  type="button"
                  onClick={handlePickMedia}
                  className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>เลือกไฟล์วิดีโอ / รูปภาพ</span>
                </button>
              </div>

              {mediaItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-control)] py-6 text-center text-xs text-[var(--text-muted)]">
                  ลากไฟล์รูปภาพ / วิดีโอมาวางที่นี่ หรือกดปุ่ม &ldquo;เลือกไฟล์วิดีโอ / รูปภาพ&rdquo;
                </div>
              ) : (
                <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {mediaItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5"
                    >
                      <div className="relative h-9 w-16 shrink-0 overflow-hidden rounded-md bg-black ring-1 ring-black/15">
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
                        <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </div>
                        <div className="truncate text-[10px] text-[var(--text-muted)]">{item.path}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="rounded bg-[var(--bg-control)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                          {item.kind}
                        </span>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          className="cursor-pointer rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          className="cursor-pointer rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMediaItems((prev) => prev.filter((x) => x.id !== item.id))
                          }
                          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-[#cf3636]/20 hover:text-[#cf3636]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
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
                          ? 'bg-[var(--cta-bg)] font-semibold text-[var(--cta-fg)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                    className="bento-focus w-14 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-center text-xs text-[var(--text-primary)]"
                  />
                  <span>วินาที</span>
                </div>
              </div>
            </div>
          ) : null}

          {type === 'camera' ? (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  เลือกกล้อง / Capture Card
                </span>
                <button
                  type="button"
                  onClick={() => void refreshCameras()}
                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>รีเฟรช</span>
                </button>
              </div>
              {cameras.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  ไม่พบกล้องหรือ Capture Card ที่เชื่อมต่ออยู่
                </p>
              ) : (
                <>
                  <select
                    value={cameraId}
                    onChange={(e) => {
                      const selected = cameras.find((c) => c.deviceId === e.target.value);
                      setCameraId(e.target.value);
                      setCameraLabel(selected?.label || 'Camera');
                    }}
                    className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    {cameras.map((cam, idx) => (
                      <option key={cam.deviceId} value={cam.deviceId} className="bg-[var(--bg-dropdown)]">
                        {cam.label || `Camera Device ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                  {isAnalogCaptureLabel(cameraLabel) ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2.5">
                      <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                        อุปกรณ์นี้เป็นการ์ด <span className="font-semibold">Analog AV</span> ซึ่งต้องเปิดผ่านโหมด <span className="font-semibold">Analog AV / DirectShow</span> เพื่อเลือกสายเหลือง (Composite)
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const cleaned = stripUsbVidPid(cameraLabel);
                          setType('dshow');
                          setDshowDeviceName(cleaned);
                          if (!name.trim() && cleaned) {
                            setName(cleaned);
                          }
                        }}
                        className="bento-focus cursor-pointer rounded-lg bg-[var(--cta-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--cta-fg)] transition hover:bg-[var(--cta-hover)]"
                      >
                        สลับไปใช้ Analog AV / DirectShow
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {type === 'desktop' ? (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  เลือกหน้าจอหรือหน้าต่างโปรแกรม
                </span>
                <button
                  type="button"
                  onClick={() => void refreshDesktopSources()}
                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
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
                    className={`flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left transition ${
                      desktopId === src.id
                        ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-control)]'
                    }`}
                  >
                    <img
                      src={src.thumbnailDataUrl}
                      alt={src.name}
                      className="aspect-video w-full bg-black object-cover"
                    />
                    <div className="p-1.5">
                      <div className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                        {src.name}
                      </div>
                      <div className="text-[10px] uppercase text-[var(--text-muted)]">{src.kind}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {type === 'browser' ? (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                  URL หน้าเว็บ
                </label>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/..."
                  className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Zoom ({Math.round(zoomFactor * 100)}%)</span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={zoomFactor}
                  onChange={(e) => setZoomFactor(Number(e.target.value))}
                  className="w-44 cursor-pointer accent-[var(--accent)]"
                />
              </div>
            </div>
          ) : null}

          {type === 'timer' ? (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  ข้อความหัวข้อด้านบนตัวเลข (ไม่ใส่ก็ได้)
                </label>
                <input
                  type="text"
                  value={timerLabel}
                  onChange={(e) => setTimerLabel(e.target.value)}
                  placeholder="เช่น เหลือเวลาการนำเสนอ / Break Time"
                  className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  สีพื้นหลังจอ LED
                </label>
                <input
                  type="color"
                  value={timerBg}
                  onChange={(e) => setTimerBg(e.target.value)}
                  className="h-8 w-12 cursor-pointer rounded border border-[var(--border-control)] bg-transparent"
                />
                <span className="text-xs text-[var(--text-muted)]">{timerBg}</span>
              </div>
            </div>
          ) : null}

          {type === 'dshow' ? (
            <div className="space-y-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  เลือกการ์ด Analog AV / DirectShow (AVerMedia)
                </span>
                <button
                  type="button"
                  onClick={() => void refreshDshowDevices()}
                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingDshow ? 'animate-spin' : ''}`} />
                  <span>รีเฟรช</span>
                </button>
              </div>

              {dshowDevices.length > 0 ? (
                <select
                  value={dshowDeviceName}
                  onChange={(e) => setDshowDeviceName(e.target.value)}
                  className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  {dshowDeviceName.trim() &&
                  !dshowDevices.some((d) => d.name === dshowDeviceName.trim()) ? (
                    <option value={dshowDeviceName.trim()} className="bg-[var(--bg-dropdown)]">
                      {dshowDeviceName.trim()}
                    </option>
                  ) : null}
                  {dshowDevices.map((dev) => (
                    <option key={dev.name} value={dev.name} className="bg-[var(--bg-dropdown)]">
                      {dev.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-[#c9881c]">
                  {loadingDshow
                    ? 'กำลังค้นหาอุปกรณ์ DirectShow...'
                    : 'ไม่พบอุปกรณ์ DirectShow — ตรวจสอบว่าเสียบ USB และลงไดรเวอร์ AVerMedia แล้ว หรือกรอกชื่ออุปกรณ์ด้านล่าง'}
                </p>
              )}

              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                  ชื่ออุปกรณ์ DirectShow (แก้เองได้หากไม่ขึ้นในรายการ)
                </label>
                <input
                  type="text"
                  value={dshowDeviceName}
                  onChange={(e) => setDshowDeviceName(e.target.value)}
                  placeholder="เช่น AVerMedia BDA Analog Capture"
                  className="bento-focus w-full rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                />
              </div>

              {/* Crossbar Pin Picker */}
              <div>
                <div className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                  ช่องรับสัญญาณ (Crossbar Input Pin)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { pin: 1, label: 'Composite สายเหลือง (Pin 1)' },
                      { pin: 2, label: 'S-Video / AV2 (Pin 2)' },
                      { pin: 0, label: 'Tuner / Pin 0' },
                      { pin: 3, label: 'Pin 3' },
                      { pin: -1, label: 'อัตโนมัติ' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.pin}
                      type="button"
                      onClick={() => setDshowPin(opt.pin)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                        dshowPin === opt.pin
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border-control)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Video Standard & Deinterlace */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
                  {(
                    [
                      { id: 'auto', label: 'ระบบภาพอัตโนมัติ' },
                      { id: 'pal', label: 'PAL 576i (ไทย)' },
                      { id: 'ntsc', label: 'NTSC 480i' },
                    ] as const
                  ).map((std) => (
                    <button
                      key={std.id}
                      type="button"
                      onClick={() => setDshowStandard(std.id)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                        dshowStandard === std.id
                          ? 'bg-[var(--cta-bg)] font-semibold text-[var(--cta-fg)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {std.label}
                    </button>
                  ))}
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={dshowDeinterlace}
                    onChange={(e) => setDshowDeinterlace(e.target.checked)}
                    className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
                  />
                  <span>ลดเส้นลายภาพ (Deinterlace)</span>
                </label>
              </div>

              {/* Native Windows Driver Dialogs */}
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={dshowDialogBusy || !dshowDeviceName.trim()}
                    onClick={async () => {
                      setDshowDialogBusy(true);
                      setDshowDialogMsg('กำลังเปิดหน้าต่าง Crossbar ของ Windows...');
                      const res = await window.ledApi.openDshowDialog(
                        editingSource?.id ?? 'preview-modal',
                        dshowDeviceName,
                        'crossbar'
                      );
                      setDshowDialogBusy(false);
                      setDshowDialogMsg(
                        res.ok
                          ? 'ตั้งค่า Crossbar เสร็จแล้ว'
                          : res.error ?? 'ไม่สามารถเปิดหน้าต่าง Crossbar ได้'
                      );
                    }}
                    className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-40"
                  >
                    <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ตั้งค่า Crossbar (เลือก Composite)</span>
                  </button>

                  <button
                    type="button"
                    disabled={dshowDialogBusy || !dshowDeviceName.trim()}
                    onClick={async () => {
                      setDshowDialogBusy(true);
                      setDshowDialogMsg('กำลังเปิดหน้าต่างตั้งค่า PAL / NTSC...');
                      const res = await window.ledApi.openDshowDialog(
                        editingSource?.id ?? 'preview-modal',
                        dshowDeviceName,
                        'video'
                      );
                      setDshowDialogBusy(false);
                      setDshowDialogMsg(
                        res.ok
                          ? 'ตั้งค่า PAL / NTSC เสร็จแล้ว'
                          : res.error ?? 'ไม่สามารถเปิดหน้าต่าง Video ได้'
                      );
                    }}
                    className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-40"
                  >
                    <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ตั้งค่า PAL / NTSC (ไดรเวอร์การ์ด)</span>
                  </button>
                </div>
                {dshowDialogMsg ? (
                  <p className="text-[11px] text-[var(--text-secondary)]">{dshowDialogMsg}</p>
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    แนะนำ: หากเสียบสาย RCA สีเหลือง ให้เลือก{' '}
                    <span className="text-[var(--text-primary)]">Composite สายเหลือง (Pin 1)</span> หรือกด{' '}
                    <span className="text-[var(--text-primary)]">ตั้งค่า Crossbar</span> เพื่อเลือก Composite จากไดรเวอร์โดยตรง
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {/* STREAM (MEDIAMTX RTMP / SRT FOR DJI DRONE & PHONE CAMERA) */}
          {type === 'stream' ? (
            <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    เซิร์ฟเวอร์รับภาพ MediaMTX (RTMP / SRT → WebRTC)
                  </span>
                  {loadingMtx ? (
                    <span className="rounded-md bg-[var(--bg-control)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      กำลังเปิด...
                    </span>
                  ) : mtxStatus?.running ? (
                    <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-text)]">
                      พร้อมรับภาพ (พอร์ต {mtxStatus.rtmpPort})
                    </span>
                  ) : (
                    <span className="rounded-md bg-[#cf3636]/20 px-2 py-0.5 text-[10px] font-medium text-[#cf3636]">
                      ไม่พร้อมใช้งาน
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void refreshMediamtx(streamPath)}
                  className="flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--bg-control)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingMtx ? 'animate-spin' : ''}`} />
                  <span>รีเฟรช IP</span>
                </button>
              </div>

              {mtxStatus?.error ? (
                <div className="rounded-lg border border-[#cf3636]/40 bg-[#cf3636]/10 p-2.5 text-[11px] text-[#cf3636]">
                  {mtxStatus.error}
                </div>
              ) : null}

              {/* Preset chips */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  อุปกรณ์ต้นทาง (Preset)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'dji', label: 'DJI Mavic / GO 4 / Fly', path: 'dji', defaultName: 'DJI Drone' },
                      { id: 'phone', label: 'กล้องมือถือ (Larix / PRISM)', path: 'phone1', defaultName: 'กล้องมือถือ 1' },
                      { id: 'custom', label: 'กำหนดเอง (RTMP / SRT)', path: streamPath || 'live', defaultName: '' },
                    ] as const
                  ).map((item) => {
                    const active = streamPreset === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setStreamPreset(item.id);
                          if (item.id !== 'custom') {
                            setStreamPath(item.path);
                            if (!editingSource && (!name.trim() || name === 'DJI Drone' || name === 'กล้องมือถือ 1')) {
                              setName(item.defaultName);
                            }
                          }
                        }}
                        className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                          active
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                            : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stream Path */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  ชื่อห้อง / Stream Path (ตั้งแยกได้หลายกล้อง เช่น dji, dji2, phone1)
                </label>
                <input
                  type="text"
                  value={streamPath}
                  onChange={(e) => setStreamPath(e.target.value.replace(/[^a-zA-Z0-9_\-/]/g, ''))}
                  placeholder="dji"
                  className="bento-input w-full rounded-xl px-3 py-2 font-mono text-sm"
                />
              </div>

              {/* Network IP & Copyable RTMP URL + QR */}
              {mtxStatus && mtxStatus.endpoints.length > 0 ? (
                <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      เลือกเครือข่าย:
                    </span>
                    {mtxStatus.endpoints.map((ep, idx) => {
                      const active = idx === selectedEndpointIdx;
                      return (
                        <button
                          key={ep.address}
                          type="button"
                          onClick={() => setSelectedEndpointIdx(idx)}
                          className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] transition ${
                            active
                              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-medium text-[var(--accent-text)]'
                              : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {ep.name} · {ep.address}
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const activeEp = mtxStatus.endpoints[selectedEndpointIdx] ?? mtxStatus.endpoints[0];
                    if (!activeEp) return null;
                    return (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        {activeEp.qrDataUrl ? (
                          <div className="shrink-0 self-start rounded-lg bg-white p-1.5">
                            <img
                              src={activeEp.qrDataUrl}
                              alt="QR RTMP URL"
                              className="h-24 w-24"
                            />
                          </div>
                        ) : null}
                        <div className="min-w-0 flex-1 space-y-2">
                          <div>
                            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                              ลิงก์ RTMP (นำไปวางใน DJI GO 4 / Larix / PRISM)
                            </div>
                            <div className="mt-1 flex items-center gap-1.5">
                              <code className="min-w-0 flex-1 truncate rounded-lg bg-[var(--bg-recessed)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]">
                                {activeEp.rtmpUrl}
                              </code>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(activeEp.rtmpUrl, 'rtmp')}
                                className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--cta-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
                              >
                                {copiedKey === 'rtmp' ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>คัดลอกแล้ว</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>คัดลอก</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              SRT URL (ทางเลือกสำหรับ Larix Broadcaster)
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <code className="min-w-0 flex-1 truncate rounded-lg bg-[var(--bg-recessed)] px-2 py-1 font-mono text-[10px] text-[var(--text-secondary)]">
                                {activeEp.srtUrl}
                              </code>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(activeEp.srtUrl, 'srt')}
                                className="shrink-0 cursor-pointer rounded-md border border-[var(--border-control)] bg-[var(--bg-control)] px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                {copiedKey === 'srt' ? 'คัดลอกแล้ว' : 'คัดลอก'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : null}

              <div className="space-y-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {streamPreset === 'dji' ? (
                  <p>
                    <span className="font-medium text-[var(--text-primary)]">วิธีใช้ DJI Mavic 2 Pro:</span>{' '}
                    ต่อ Wi-Fi/Hotspot เดียวกัน (หรือ Tailscale) → เปิดแอป{' '}
                    <span className="text-[var(--text-primary)]">DJI GO 4 → Live Broadcast → Custom RTMP</span>{' '}
                    → สแกน QR หรือวางลิงก์ RTMP ด้านบนแล้วกดเริ่มสตรีม ภาพจะขึ้นจออัตโนมัติ
                  </p>
                ) : (
                  <p>
                    <span className="font-medium text-[var(--text-primary)]">วิธีใช้กล้องมือถือ:</span>{' '}
                    เปิดแอป <span className="text-[var(--text-primary)]">Larix Broadcaster</span> หรือ{' '}
                    <span className="text-[var(--text-primary)]">PRISM Live Studio</span> (ฟรีทั้ง iOS/Android) →
                    เลือก <span className="text-[var(--text-primary)]">Custom RTMP</span> → วางลิงก์ด้านบนแล้วกดถ่ายทอดสด
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="bento-focus cursor-pointer rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)]"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="bento-focus cursor-pointer rounded-xl bg-[var(--cta-bg)] px-5 py-2 text-xs font-semibold text-[var(--cta-fg)] transition duration-150 ease-out hover:bg-[var(--cta-hover)]"
          >
            บันทึก Source
          </button>
        </div>
      </form>
    </div>
  );
};
