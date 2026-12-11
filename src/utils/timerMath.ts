import type { TimerMode, TimerState } from '../types/studio';

export interface TimerDisplayComputed {
  mode: TimerMode;
  text: string;
  color: string;
  blink: boolean;
  remainingMs: number;
  isOverLimit: boolean;
  canStart: boolean;
  statusLabel: string;
}

export function getEffectiveRemainingMs(timer: TimerState, now = Date.now()): number {
  if (timer.isRunning) {
    return Math.max(0, timer.endTimestamp - now);
  }
  return Math.max(0, timer.remainingMs);
}

export function getEffectiveElapsedMs(timer: TimerState, now = Date.now()): number {
  if (timer.isRunning) {
    return Math.max(0, now - (timer.startTimestamp || now));
  }
  return Math.max(0, timer.elapsedMs || 0);
}

export function formatMmSs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function computeTimerDisplay(timer: TimerState, now = Date.now()): TimerDisplayComputed {
  const mode: TimerMode = timer.mode === 'countup' ? 'countup' : 'countdown';

  if (mode === 'countup') {
    const elapsedMs = getEffectiveElapsedMs(timer, now);
    const text = formatMmSs(elapsedMs);
    const limitMs = Math.max(0, timer.countUpLimitMs ?? 10 * 60 * 1000);
    const isOverLimit = limitMs > 0 && elapsedMs >= limitMs;
    const blink = Boolean(isOverLimit && timer.countUpBlink);
    const color = blink ? '#ff0000' : isOverLimit ? '#ef4444' : '#ffffff';

    let statusLabel = 'พร้อมเริ่ม 00:00';
    if (isOverLimit) {
      statusLabel = 'เกินเวลาที่กำหนด';
    } else if (timer.isRunning) {
      statusLabel = 'กำลังจับเวลา';
    } else if (elapsedMs > 0) {
      statusLabel = 'หยุดชั่วคราว';
    }

    return {
      mode,
      text,
      color,
      blink,
      remainingMs: elapsedMs,
      isOverLimit,
      canStart: !timer.isRunning,
      statusLabel,
    };
  }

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
    mode,
    text,
    color,
    blink,
    remainingMs,
    isOverLimit: isExpiredNow && remainingMs === 0,
    canStart: !timer.isRunning && remainingMs > 0,
    statusLabel,
  };
}
