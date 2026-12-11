import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TimerState } from '../types/studio';
import { computeTimerDisplay } from '../utils/timerMath';

interface TimerDisplayProps {
  timer: TimerState;
  mode: 'fullscreen' | 'pip';
  backgroundColor?: string;
  label?: string;
  pipScale?: number;
}

export const TimerDisplay: React.FC<TimerDisplayProps> = ({
  timer,
  mode,
  backgroundColor = '#000000',
  label = '',
  pipScale = 1,
}) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const [fontSize, setFontSize] = useState<number>(mode === 'pip' ? 32 : 96);

  useEffect(() => {
    setNow(Date.now());
    if (!timer.isRunning) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 100);
    return () => window.clearInterval(id);
  }, [
    timer.mode,
    timer.isRunning,
    timer.endTimestamp,
    timer.remainingMs,
    timer.startTimestamp,
    timer.elapsedMs,
    timer.countUpLimitMs,
    timer.countUpBlink,
  ]);

  const computed = computeTimerDisplay(timer, now);

  useLayoutEffect(() => {
    if (mode !== 'fullscreen') return;

    const fitText = () => {
      const box = boxRef.current;
      const txt = textRef.current;
      if (!box || !txt) return;
      const boxRect = box.getBoundingClientRect();
      if (boxRect.width <= 0 || boxRect.height <= 0) return;

      const baseSize = 100;
      txt.style.fontSize = `${baseSize}px`;
      const txtRect = txt.getBoundingClientRect();
      if (txtRect.width <= 0 || txtRect.height <= 0) return;

      const scaleW = (boxRect.width * 0.9) / txtRect.width;
      const scaleH = (boxRect.height * (label ? 0.72 : 0.86)) / txtRect.height;
      const scale = Math.min(scaleW, scaleH);
      const nextSize = Math.max(12, Math.floor(baseSize * scale));
      setFontSize(nextSize);
      txt.style.fontSize = `${nextSize}px`;
    };

    fitText();

    const observer = new ResizeObserver(fitText);
    if (boxRef.current) {
      observer.observe(boxRef.current);
    }
    return () => observer.disconnect();
  }, [mode, computed.text.length, label]);

  if (mode === 'pip') {
    const pipFontSize = Math.max(12, Math.round(56 * pipScale));
    const padX = Math.max(8, Math.round(22 * pipScale));
    const padY = Math.max(4, Math.round(12 * pipScale));
    const radius = Math.max(6, Math.round(14 * pipScale));
    return (
      <div
        className="border border-white/25 bg-black/80 shadow-2xl backdrop-blur-sm select-none"
        style={{
          padding: `${padY}px ${padX}px`,
          borderRadius: `${radius}px`,
          transformOrigin: 'center',
        }}
      >
        <div
          className={`font-bold leading-none tabular-nums tracking-tight ${
            computed.blink ? 'led-blink' : ''
          }`}
          style={{
            fontSize: `${pipFontSize}px`,
            color: computed.color,
            fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif",
          }}
        >
          {computed.text}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={boxRef}
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden select-none"
      style={{ backgroundColor }}
    >
      {label ? (
        <div className="mb-2 px-4 text-center text-lg font-semibold tracking-wide text-white/80">
          {label}
        </div>
      ) : null}
      <div
        ref={textRef}
        className={`whitespace-nowrap text-center font-bold leading-none tabular-nums ${
          computed.blink ? 'led-blink' : ''
        }`}
        style={{
          fontSize: `${fontSize}px`,
          color: computed.color,
          fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif",
        }}
      >
        {computed.text}
      </div>
    </div>
  );
};
