import React, { useEffect, useRef, useState } from 'react';
import type { CornerPosition, OverlayState, TimerState } from '../types/studio';
import { toMediaUrl } from '../utils/mediaUrl';
import { TimerDisplay } from './TimerDisplay';

interface OverlayLayerProps {
  overlays: OverlayState;
  timer: TimerState;
}

function getCornerClass(pos: CornerPosition, hasTickerTop: boolean, hasTickerBottom: boolean): string {
  const topOffset = hasTickerTop ? 'top-[10%]' : 'top-[4%]';
  const bottomOffset = hasTickerBottom ? 'bottom-[10%]' : 'bottom-[4%]';
  switch (pos) {
    case 'top-left':
      return `${topOffset} left-[3%]`;
    case 'top-right':
      return `${topOffset} right-[3%]`;
    case 'bottom-left':
      return `${bottomOffset} left-[3%]`;
    case 'bottom-right':
      return `${bottomOffset} right-[3%]`;
  }
}

export const OverlayLayer: React.FC<OverlayLayerProps> = ({ overlays, timer }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [nowDate, setNowDate] = useState(() => new Date());

  useEffect(() => {
    const updateScale = () => {
      const el = containerRef.current;
      if (!el) return;
      const w = el.clientWidth;
      if (w > 0) {
        setScale(w / 1920);
      }
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!overlays.clock.enabled) return;
    setNowDate(new Date());
    const id = window.setInterval(() => setNowDate(new Date()), 500);
    return () => window.clearInterval(id);
  }, [overlays.clock.enabled]);

  const ticker = overlays.ticker;
  const clock = overlays.clock;
  const logo = overlays.logo;
  const timerPip = overlays.timerPip;

  const hasTickerTop = ticker.enabled && ticker.position === 'top';
  const hasTickerBottom = ticker.enabled && ticker.position === 'bottom';

  const timeString = nowDate.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: clock.showSeconds ? '2-digit' : undefined,
    hour12: false,
  });

  const dateString = clock.showDate
    ? nowDate.toLocaleDateString('th-TH', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Logo Corner Overlay (Image or Spinning Video) */}
      {logo.enabled && logo.path ? (
        <div
          className={`absolute z-10 ${getCornerClass(
            logo.position,
            hasTickerTop,
            hasTickerBottom
          )}`}
          style={{
            opacity: Math.max(0.1, Math.min(1, logo.opacity)),
            width: `${Math.max(16, Math.round(logo.widthPx * scale))}px`,
            mixBlendMode: logo.blendScreen ? 'screen' : 'normal',
          }}
        >
          {/\.(mp4|webm|mov|m4v|mkv)$/i.test(logo.path) ? (
            <video
              key={logo.path}
              src={toMediaUrl(logo.path)}
              autoPlay
              loop
              muted
              playsInline
              className="h-auto w-full object-contain"
            />
          ) : (
            <img
              src={toMediaUrl(logo.path)}
              alt="Logo Overlay"
              className="h-auto w-full object-contain drop-shadow-lg"
              draggable={false}
            />
          )}
        </div>
      ) : null}

      {/* Clock Corner Overlay */}
      {clock.enabled ? (
        <div
          className={`absolute z-20 ${getCornerClass(
            clock.position,
            hasTickerTop,
            hasTickerBottom
          )}`}
        >
          <div
            className="rounded-xl border border-white/20 bg-black/75 text-white shadow-xl backdrop-blur-sm"
            style={{
              padding: `${Math.max(4, Math.round(10 * scale))}px ${Math.max(
                8,
                Math.round(18 * scale)
              )}px`,
            }}
          >
            <div
              className="font-bold leading-none tabular-nums"
              style={{ fontSize: `${Math.max(10, Math.round(34 * scale))}px` }}
            >
              {timeString}
            </div>
            {dateString ? (
              <div
                className="mt-1 text-center text-white/80"
                style={{ fontSize: `${Math.max(8, Math.round(16 * scale))}px` }}
              >
                {dateString}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Timer PiP Overlay */}
      {timerPip.enabled ? (
        <div
          className={`absolute z-20 ${getCornerClass(
            timerPip.position,
            hasTickerTop,
            hasTickerBottom
          )}`}
        >
          <TimerDisplay
            timer={timer}
            mode="pip"
            pipScale={Math.max(0.2, timerPip.scale * scale * 1.4)}
          />
        </div>
      ) : null}

      {/* Ticker / Announcement Bar */}
      {ticker.enabled && ticker.text.trim() ? (
        <div
          className={`absolute left-0 right-0 z-30 flex items-center overflow-hidden ${
            ticker.position === 'top' ? 'top-0' : 'bottom-0'
          }`}
          style={{
            backgroundColor: ticker.bgColor,
            color: ticker.textColor,
            paddingTop: `${Math.max(3, Math.round(10 * scale))}px`,
            paddingBottom: `${Math.max(3, Math.round(10 * scale))}px`,
          }}
        >
          {ticker.mode === 'scroll' ? (
            <div
              className="ticker-track whitespace-nowrap font-semibold"
              style={{
                fontSize: `${Math.max(9, Math.round(ticker.fontSizePx * scale))}px`,
                animationDuration: `${Math.max(4, ticker.speedSec)}s`,
              }}
            >
              {ticker.text}
            </div>
          ) : (
            <div
              className="w-full truncate px-6 text-center font-semibold"
              style={{
                fontSize: `${Math.max(9, Math.round(ticker.fontSizePx * scale))}px`,
              }}
            >
              {ticker.text}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
