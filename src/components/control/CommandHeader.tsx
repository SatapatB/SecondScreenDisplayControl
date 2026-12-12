import React from 'react';
import { Monitor, Plus, RefreshCw, Smartphone, Tv } from 'lucide-react';
import type { DisplayInfo, RemoteStatus, ScalingMode } from '../../types/studio';

export type CategoryFilter = 'all' | 'media' | 'live' | 'browser' | 'timer';

interface CommandHeaderProps {
  categoryFilter: CategoryFilter;
  displays: DisplayInfo[];
  selectedDisplayId: number | null;
  scaling: ScalingMode;
  studioMode: boolean;
  remoteStatus: RemoteStatus;
  onSelectCategory: (cat: CategoryFilter) => void;
  onSelectDisplay: (id: number) => void;
  onRefreshDisplays: () => void;
  onChangeScaling: (scaling: ScalingMode) => void;
  onToggleStudioMode: () => void;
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
  remoteStatus,
  onSelectCategory,
  onSelectDisplay,
  onRefreshDisplays,
  onChangeScaling,
  onToggleStudioMode,
  onOpenRemoteModal,
  onOpenAddModal,
}) => {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#0f1014] px-5 py-2.5">
      {/* Left: Brand + Category Filter Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.08] bg-[#181920] text-zinc-200">
            <Tv className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              LED Studio
            </span>
            <span className="text-[11px] font-medium text-zinc-500">v1.0.8</span>
          </div>
        </div>

        <nav
          aria-label="กรองประเภท Source"
          className="flex items-center rounded-xl border border-white/[0.07] bg-[#141519] p-0.5"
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
                    ? 'bg-[#252830] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Right: Display Selector, Scaling, Mode, Add Source */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Display Target Picker */}
        <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.07] bg-[#141519] px-2.5 py-1">
          <Monitor className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
          <select
            aria-label="เลือกจอปลายทาง"
            value={selectedDisplayId ?? ''}
            onChange={(e) => onSelectDisplay(Number(e.target.value))}
            className="bento-focus cursor-pointer bg-transparent text-xs font-medium text-zinc-200"
          >
            {displays.map((d, idx) => (
              <option key={d.id} value={d.id} className="bg-[#141519] text-zinc-100">
                {`จอ ${idx + 1}: ${d.label}${d.isPrimary ? ' [หลัก]' : ' [Extend]'}`}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onRefreshDisplays}
            aria-label="รีเฟรชรายการจอ"
            title="รีเฟรชรายการจอ"
            className="bento-focus cursor-pointer rounded-lg p-1 text-zinc-400 transition duration-150 ease-out hover:bg-[#252830] hover:text-zinc-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Scaling Segmented Control */}
        <div
          role="group"
          aria-label="สัดส่วนภาพบนจอ LED"
          className="flex items-center rounded-xl border border-white/[0.07] bg-[#141519] p-0.5"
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
                    ? 'bg-[#252830] text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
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
          className="flex items-center rounded-xl border border-white/[0.07] bg-[#141519] p-0.5"
        >
          <button
            type="button"
            aria-pressed={!studioMode}
            onClick={() => {
              if (studioMode) onToggleStudioMode();
            }}
            className={`bento-focus cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition duration-150 ease-out ${
              !studioMode
                ? 'bg-[#252830] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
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
                ? 'bg-[#252830] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {studioMode ? (
              <span className="h-1.5 w-1.5 rounded-full bg-[#249a68]" aria-hidden="true" />
            ) : null}
            <span>Studio</span>
          </button>
        </div>

        {/* Mobile Remote Control Trigger */}
        <button
          type="button"
          onClick={onOpenRemoteModal}
          title="ควบคุมผ่านมือถือ (QR Code)"
          className={`bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition duration-150 ease-out ${
            remoteStatus.running
              ? 'border-emerald-500/30 bg-[#121f1a] text-emerald-100 hover:bg-[#192c25]'
              : 'border-white/[0.07] bg-[#141519] text-zinc-200 hover:bg-[#252830]'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              remoteStatus.running ? 'bg-[#249a68]' : 'bg-zinc-500'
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
          className="bento-focus flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#3b6fd8] px-3.5 py-1.5 text-xs font-medium text-white transition duration-150 ease-out hover:bg-[#4a7de3]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>เพิ่ม Source</span>
        </button>
      </div>
    </header>
  );
};
