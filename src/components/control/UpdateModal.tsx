import React from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { UpdateStatus } from '../../types/studio';

interface UpdateModalProps {
  isOpen: boolean;
  status: UpdateStatus;
  onClose: () => void;
  onCheck: () => void;
  onDownload: () => void;
  onCancelDownload: () => void;
  onInstall: () => void;
  onOpenReleases: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  status,
  onClose,
  onCheck,
  onDownload,
  onCancelDownload,
  onInstall,
  onOpenReleases,
}) => {
  if (!isOpen) return null;

  const isChecking = status.phase === 'checking';
  const isAvailable = status.phase === 'available';
  const isDownloading = status.phase === 'downloading';
  const isDownloaded = status.phase === 'downloaded';
  const isInstalling = status.phase === 'installing';
  const isUpToDate = status.phase === 'up-to-date';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="bento-tile flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              ตรวจสอบอัปเดตโปรแกรม
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="bento-focus cursor-pointer rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-5 text-xs">
          {/* Version summary card */}
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3.5">
            <div>
              <div className="text-[11px] text-[var(--text-secondary)]">เวอร์ชันปัจจุบัน</div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                  v{status.currentVersion}
                </span>
                <span className="rounded-md bg-[var(--bg-control)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  {status.isPortable ? 'Portable' : status.isPackaged ? 'Installed' : 'Dev'}
                </span>
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] text-[var(--text-secondary)]">เวอร์ชันล่าสุด</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                {status.latestVersion ? `v${status.latestVersion}` : '—'}
              </div>
            </div>
          </div>

          {/* Status Banner */}
          {isChecking ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3.5 text-[var(--text-secondary)]">
              <RefreshCw className="h-4 w-4 animate-spin text-[var(--accent-text)]" />
              <span>กำลังเชื่อมต่อ GitHub เพื่อตรวจสอบเวอร์ชันล่าสุด...</span>
            </div>
          ) : null}

          {isUpToDate ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 text-[var(--accent-text)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>คุณใช้งานเวอร์ชันล่าสุดอยู่แล้ว (v{status.currentVersion})</span>
            </div>
          ) : null}

          {isAvailable ? (
            <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5">
              <div className="font-semibold text-[var(--accent-text)]">
                มีเวอร์ชันใหม่พร้อมอัปเดต: v{status.latestVersion}
              </div>
              {status.assetName ? (
                <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  ไฟล์: <span className="font-mono">{status.assetName}</span> (
                  {formatBytes(status.assetSize)})
                </div>
              ) : null}
            </div>
          ) : null}

          {isDownloading ? (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-primary)]">
                  กำลังดาวน์โหลด v{status.latestVersion}...
                </span>
                <span className="font-mono font-semibold tabular-nums text-[var(--accent-text)]">
                  {status.downloadProgress}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                  style={{ width: `${Math.max(2, status.downloadProgress)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>
                  {formatBytes(status.downloadedBytes)} / {formatBytes(status.totalBytes)}
                </span>
                <button
                  type="button"
                  onClick={onCancelDownload}
                  className="cursor-pointer text-[var(--text-secondary)] underline hover:text-[var(--text-primary)]"
                >
                  ยกเลิก
                </button>
              </div>
            </div>
          ) : null}

          {isDownloaded ? (
            <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5">
              <div className="font-semibold text-[var(--accent-text)]">
                ดาวน์โหลด v{status.latestVersion} เสร็จสมบูรณ์!
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                กดปุ่ม &ldquo;ติดตั้งและรีสตาร์ท&rdquo; โปรแกรมจะปิดตัวเอง อัปเดตไฟล์อัตโนมัติ และเปิดขึ้นมาใหม่ทันที
              </p>
            </div>
          ) : null}

          {isInstalling ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 text-[var(--accent-text)]">
              <RefreshCw className="h-4 w-4 animate-spin" />
              <span>กำลังติดตั้งอัปเดตและรีสตาร์ทโปรแกรม...</span>
            </div>
          ) : null}

          {status.phase === 'error' && status.error ? (
            <div className="rounded-xl border border-[#cf3636]/40 bg-[#cf3636]/10 p-3.5 text-[#cf3636]">
              {status.error}
            </div>
          ) : null}

          {/* Release Notes */}
          {status.releaseNotes ? (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                รายละเอียดการเปลี่ยนแปลง ({status.releaseName || `v${status.latestVersion}`})
              </div>
              <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-3 font-sans text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {status.releaseNotes}
              </pre>
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onOpenReleases}
            className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เปิดหน้า GitHub</span>
          </button>

          <div className="flex items-center gap-2">
            {!isDownloading && !isInstalling ? (
              <button
                type="button"
                disabled={isChecking}
                onClick={onCheck}
                className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                <span>เช็คอัปเดต</span>
              </button>
            ) : null}

            {isAvailable && status.assetName ? (
              <button
                type="button"
                onClick={onDownload}
                className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ดาวน์โหลดอัปเดต</span>
              </button>
            ) : null}

            {isDownloaded ? (
              <button
                type="button"
                onClick={onInstall}
                className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-4 py-2 text-xs font-semibold text-[var(--cta-fg)] hover:bg-[var(--cta-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ติดตั้งและรีสตาร์ท</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
