import React from 'react';
import { Monitor, Moon, Plus, RefreshCw, Smartphone, Sun, Tv } from 'lucide-react';
import type { DisplayInfo, RemoteStatus, ScalingMode, ThemeMode } from '../../types/studio';

export type CategoryFilter = 'all' | 'media' | 'live' | 'browser' | 'timer';

interface CommandHeaderProps {
  categoryFilter: CategoryFilter;
  displays: DisplayInfo[];
  selectedDisplayId: number | null;
  scaling: ScalingMode;
  studioMode: boolean;
  theme: ThemeMode;
  remoteStatus: RemoteStatus;
  onSelectCategory: (cat: CategoryFilter) => void;
  onSelectDisplay: (id: number) => void;
  onRefreshDisplays: () => void;
  onChangeScaling: (scaling: ScalingMode) => void;
  onToggleStudioMode: () => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onOpenRemoteModal: () => void;
  onOpenAddModal: () => void;
}

const CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'media', label: 'Media' },
  { id: 'live', label: 'Live' },
  { id: 'browser', label: 'Web' },
  { id: 'timer', label: 'Timer' },
];

const SCALING_OPTIONS: { value: ScalingMode; label: string }[] = [
  { value: 'contain', label: 'Fit' },
  { value: 'cover', label: 'Cover' },
  { value: 'fill', label: 'Stretch' },
];

export const CommandHeader: React.FC<CommandHeaderProps> = ({
  categoryFilter,
  displays,
  selectedDisplayId,
  scaling,
  studioMode,
  theme,
  remoteStatus,
  onSelectCategory,
  onSelectDisplay,
  onRefreshDisplays,
  onChangeScaling,
  onToggleStudioMode,
  onChangeTheme,
  onOpenRemoteModal,
  onOpenAddModal,
}) => {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-header)] px-5 py-2.5">
      {/* Left: Brand + Category Filter Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)]">
            <Tv className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              LED Studio
            </span>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">v1.0.11</span>
          </div>
        </div>

        <nav
          aria-label="กรองประเภท Source"
          className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5"
        >
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectCategory(cat.id)}
                className={`bento-focus cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition duration-150 ease-out ${
                  active
                    ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Right: Display Selector, Scaling, Mode, Theme, Remote, Add Source */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Display Target Picker */}
        <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] px-2.5 py-1">
          <Monitor className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
          <select
            aria-label="เลือกจอปลายทาง"
            value={selectedDisplayId ?? ''}
            onChange={(e) => onSelectDisplay(Number(e.target.value))}
            className="bento-focus cursor-pointer bg-transparent text-xs font-medium text-[var(--text-primary)]"
          >
            {displays.map((d, idx) => (
              <option
                key={d.id}
                value={d.id}
                className="bg-[var(--bg-dropdown)] text-[var(--text-primary)]"
              >
                {`จอ ${idx + 1}: ${d.label}${d.isPrimary ? ' [หลัก]' : ' [Extend]'}`}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onRefreshDisplays}
            aria-label="รีเฟรชรายการจอ"
            title="รีเฟรชรายการจอ"
            className="bento-focus cursor-pointer rounded-lg p-1 text-[var(--text-secondary)] transition duration-150 ease-out hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Scaling Segmented Control */}
        <div
          role="group"
          aria-label="สัดส่วนภาพบนจอ LED"
          className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5"
        >
          {SCALING_OPTIONS.map((opt) => {
            const active = scaling === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChangeScaling(opt.value)}
                className={`bento-focus cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition duration-150 ease-out ${
                  active
                    ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Direct vs Studio Mode Segmented Control */}
        <div
          role="group"
          aria-label="โหมดการสลับภาพ"
          className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5"
        >
          <button
            type="button"
            aria-pressed={!studioMode}
            onClick={() => {
              if (studioMode) onToggleStudioMode();
            }}
            className={`bento-focus cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition duration-150 ease-out ${
              !studioMode
                ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Direct
          </button>
          <button
            type="button"
            aria-pressed={studioMode}
            onClick={() => {
              if (!studioMode) onToggleStudioMode();
            }}
            className={`bento-focus flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition duration-150 ease-out ${
              studioMode
                ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {studioMode ? (
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
            ) : null}
            <span>Studio</span>
          </button>
        </div>

        {/* Light / Dark Theme Pill Switcher */}
        <div
          role="group"
          aria-label="สลับโหมดสีหน้าจอ"
          className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-recessed)] p-0.5"
        >
          <button
            type="button"
            aria-pressed={theme === 'light'}
            title="โหมดสว่าง (Light Mode)"
            aria-label="โหมดสว่าง (Light Mode)"
            onClick={() => onChangeTheme('light')}
            className={`bento-focus flex cursor-pointer items-center justify-center rounded-lg p-1.5 transition duration-150 ease-out ${
              theme === 'light'
                ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={theme === 'dark'}
            title="โหมดมืด (Dark Mode)"
            aria-label="โหมดมืด (Dark Mode)"
            onClick={() => onChangeTheme('dark')}
            className={`bento-focus flex cursor-pointer items-center justify-center rounded-lg p-1.5 transition duration-150 ease-out ${
              theme === 'dark'
                ? 'bg-[var(--bg-active-tab)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Mobile Remote Control Trigger */}
        <button
          type="button"
          onClick={onOpenRemoteModal}
          title="ควบคุมผ่านมือถือ (QR Code)"
          className={`bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition duration-150 ease-out ${
            remoteStatus.running
              ? 'border-[var(--output-on-border)] bg-[var(--output-on-bg)] text-[var(--output-on-text)]'
              : 'border-[var(--border-control)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)]'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              remoteStatus.running ? 'bg-[var(--accent)]' : 'bg-[var(--text-muted)]'
            }`}
            aria-hidden="true"
          />
          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            รีโมท
            {remoteStatus.running && remoteStatus.clientCount > 0
              ? ` (${remoteStatus.clientCount})`
              : ''}
          </span>
        </button>

        {/* Add Source Primary CTA */}
        <button
          type="button"
          onClick={onOpenAddModal}
          className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--cta-bg)] px-3.5 py-1.5 text-xs font-semibold text-[var(--cta-fg)] transition duration-150 ease-out hover:bg-[var(--cta-hover)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>เพิ่ม Source</span>
        </button>
      </div>
    </header>
  );
};
