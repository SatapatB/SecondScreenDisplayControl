import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  Power,
  RefreshCw,
  Smartphone,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { RemoteStatus } from '../../types/studio';

interface RemoteControlModalProps {
  isOpen: boolean;
  remoteStatus: RemoteStatus;
  onClose: () => void;
  onStartServer: () => Promise<void>;
  onStopServer: () => Promise<void>;
  onRegeneratePin: () => Promise<void>;
  onToggleRequirePin: (requirePin: boolean) => Promise<void>;
}

export const RemoteControlModal: React.FC<RemoteControlModalProps> = ({
  isOpen,
  remoteStatus,
  onClose,
  onStartServer,
  onStopServer,
  onRegeneratePin,
  onToggleRequirePin,
}) => {
  const [selectedUrlIndex, setSelectedUrlIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (selectedUrlIndex >= remoteStatus.urls.length) {
      setSelectedUrlIndex(0);
    }
  }, [remoteStatus.urls.length, selectedUrlIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedUrl = remoteStatus.urls[selectedUrlIndex] ?? remoteStatus.urls[0] ?? null;

  const handleToggleServer = async () => {
    setBusy(true);
    try {
      if (remoteStatus.running) {
        await onStopServer();
      } else {
        await onStartServer();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!selectedUrl) return;
    try {
      await navigator.clipboard.writeText(selectedUrl.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="remote-modal-title"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)]">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="remote-modal-title" className="text-sm font-semibold text-[var(--text-primary)]">
                ควบคุมผ่านมือถือ (Web Remote)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                สแกน QR Code จากเบราว์เซอร์มือถือ ไม่ต้องลงแอปเพิ่ม
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างรีโมท"
            className="bento-focus cursor-pointer rounded-lg p-1.5 text-[var(--text-secondary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Status Strip + Power Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  remoteStatus.running ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]'
                }`}
                aria-hidden="true"
              />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {remoteStatus.running
                    ? `กำลังเปิดใช้งาน (Port ${remoteStatus.port})`
                    : 'เซิร์ฟเวอร์รีโมทปิดอยู่'}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <Users className="h-3 w-3" aria-hidden="true" />
                  <span>เชื่อมต่ออยู่ {remoteStatus.clientCount} เครื่อง</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleServer()}
              className={`bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition duration-150 ease-out disabled:opacity-50 ${
                remoteStatus.running
                  ? 'border border-[#cf3636]/40 bg-[#cf3636]/15 text-[#cf3636] hover:bg-[#cf3636]/25'
                  : 'bg-[var(--cta-bg)] text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]'
              }`}
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{remoteStatus.running ? 'ปิดรีโมท' : 'เปิดเซิร์ฟเวอร์รีโมท'}</span>
            </button>
          </div>

          {remoteStatus.error ? (
            <div className="rounded-xl border border-[#cf3636]/40 bg-[#cf3636]/15 px-3.5 py-2.5 text-xs text-[#cf3636]">
              {remoteStatus.error}
            </div>
          ) : null}

          {remoteStatus.running ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              {/* QR Column */}
              <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-4 sm:col-span-5">
                {selectedUrl ? (
                  <>
                    <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-white p-2">
                      <img
                        src={selectedUrl.qrDataUrl}
                        alt="QR Code สำหรับเปิดรีโมทบนมือถือ"
                        className="h-40 w-40 object-contain"
                      />
                    </div>
                    <span className="mt-2.5 text-center text-[11px] font-medium text-[var(--text-secondary)]">
                      {selectedUrl.name}
                    </span>
                  </>
                ) : (
                  <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                    ไม่พบ Network IP ที่ใช้งานได้
                  </div>
                )}
              </div>

              {/* URL + PIN Column */}
              <div className="flex flex-col justify-between gap-3 sm:col-span-7">
                {/* Network Selector if multiple adapters */}
                {remoteStatus.urls.length > 1 ? (
                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <Wifi className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                      <span>เลือกเครือข่าย (Wi-Fi / Hotspot)</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {remoteStatus.urls.map((item, idx) => (
                        <button
                          key={item.address}
                          type="button"
                          onClick={() => setSelectedUrlIndex(idx)}
                          className={`bento-focus cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition duration-150 ease-out ${
                            idx === selectedUrlIndex
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {item.name} ({item.address})
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* URL Copy Box */}
                {selectedUrl ? (
                  <div>
                    <div className="mb-1 text-xs font-medium text-[var(--text-secondary)]">
                      ลิงก์เปิดบนมือถือ
                    </div>
                    <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3 py-2">
                      <code className="min-w-0 flex-1 truncate text-xs text-[var(--text-primary)]">
                        {selectedUrl.url}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl()}
                        className="bento-focus flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-control)] bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)]"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                            <span>คัดลอกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>คัดลอก</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* PIN Section */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <KeyRound className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                      <span>รหัส PIN 4 หลัก</span>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                      <Lock className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                      <span>บังคับใช้ PIN</span>
                      <input
                        type="checkbox"
                        checked={remoteStatus.requirePin}
                        onChange={(e) => void onToggleRequirePin(e.target.checked)}
                        className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
                      />
                    </label>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-3">
                    <div
                      className={`text-3xl font-bold tracking-[0.25em] tabular-nums ${
                        remoteStatus.requirePin
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] line-through'
                      }`}
                    >
                      {remoteStatus.pin}
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRegeneratePin()}
                      className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>สุ่ม PIN ใหม่</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Field Tips */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">คำแนะนำหน้างาน:</span> มือถือและโน้ตบุ๊กต้องอยู่{' '}
            <span className="font-medium text-[var(--text-primary)]">Wi-Fi เดียวกัน</span> หรือปล่อย{' '}
            <span className="font-medium text-[var(--text-primary)]">Hotspot จากมือถือ</span> ให้โน้ตบุ๊กเชื่อมต่อ • หาก Windows Firewall
            เด้งถามครั้งแรก ให้กด <span className="font-medium text-[var(--text-primary)]">Allow access</span>
          </div>
        </div>
      </div>
    </div>
  );
};
