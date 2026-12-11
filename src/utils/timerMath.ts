import type { TimerState } from '../types/studio';

export interface TimerDisplayComputed {
  text: string;
  color: string;
  blink: boolean;
  remainingMs: number;
  statusLabel: string;
}

export function getEffectiveRemainingMs(timer: TimerState, now = Date.now()): number {
  if (timer.isRunning) {
    return Math.max(0, timer.endTimestamp - now);
  }
  return Math.max(0, timer.remainingMs);
}

export function computeTimerDisplay(timer: TimerState, now = Date.now()): TimerDisplayComputed {
  const remainingMs = getEffectiveRemainingMs(timer, now);
  const totalSeconds = remainingMs === 0 ? 0 : Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const text = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const isExpiredNow = timer.isExpired || (timer.isRunning && remainingMs === 0);
  const blink = remainingMs === 0 && isExpiredNow;

  let color = '#ffffff';
  if (blink) {
    color = '#ff0000';
  } else if (remainingMs > 0 && totalSeconds <= 10) {
    color = '#ef4444';
  } else if (remainingMs > 0 && totalSeconds <= 60) {
    color = '#facc15';
  }

  let statusLabel = 'พร้อมทำงาน';
  if (isExpiredNow && remainingMs === 0) {
    statusLabel = 'หมดเวลา';
  } else if (timer.isRunning) {
    statusLabel = 'กำลังนับถอยหลัง';
  } else if (remainingMs < timer.configuredMs && remainingMs > 0) {
    statusLabel = 'หยุดชั่วคราว';
  }

  return {
    text,
    color,
    blink,
    remainingMs,
    statusLabel,
  };
}
