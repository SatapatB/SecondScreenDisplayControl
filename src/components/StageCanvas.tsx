import React, { useEffect, useRef, useState } from 'react';
import type {
  OverlayState,
  ScalingMode,
  StudioSource,
  TimerState,
  TransitionType,
} from '../types/studio';
import { SourceRenderer } from './SourceRenderer';
import { OverlayLayer } from './OverlayLayer';

interface StageCanvasProps {
  source: StudioSource | null;
  role: 'monitor' | 'output';
  scaling: ScalingMode;
  transitionType: TransitionType;
  transitionDurationMs: number;
  blackout: boolean;
  freeze: boolean;
  timer: TimerState;
  overlays: OverlayState;
  masterMuted: boolean;
  masterVolume: number;
  showOverlays?: boolean;
  onMediaEnded?: (sourceId: string) => void;
  refreshNonce?: number;
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  source,
  role,
  scaling,
  transitionType,
  transitionDurationMs,
  blackout,
  freeze,
  timer,
  overlays,
  masterMuted,
  masterVolume,
  showOverlays = true,
  onMediaEnded,
  refreshNonce = 0,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const freezeCanvasRef = useRef<HTMLCanvasElement>(null);

  const [prevSource, setPrevSource] = useState<StudioSource | null>(null);
  const [fadeInActive, setFadeInActive] = useState(false);
  const [frozenSnapshotActive, setFrozenSnapshotActive] = useState(false);

  const activeIdRef = useRef<string | null>(source?.id ?? null);
  const activeSourceSnapshotRef = useRef<StudioSource | null>(source);

  // Track source switches for Cut / Fade transitions
  useEffect(() => {
    const nextId = source?.id ?? null;
    if (nextId !== activeIdRef.current) {
      if (transitionType === 'fade' && activeSourceSnapshotRef.current) {
        setPrevSource(activeSourceSnapshotRef.current);
        setFadeInActive(false);
        const raf = requestAnimationFrame(() => {
          setFadeInActive(true);
        });
        const timerId = window.setTimeout(() => {
          setPrevSource(null);
          setFadeInActive(false);
        }, transitionDurationMs);
        activeIdRef.current = nextId;
        activeSourceSnapshotRef.current = source;
        return () => {
          cancelAnimationFrame(raf);
          window.clearTimeout(timerId);
        };
      }
      setPrevSource(null);
      setFadeInActive(false);
      activeIdRef.current = nextId;
    }
    activeSourceSnapshotRef.current = source;
  }, [source, transitionType, transitionDurationMs]);

  // Handle Freeze Frame snapshot onto canvas
  useEffect(() => {
    if (!freeze) {
      setFrozenSnapshotActive(false);
      return;
    }

    const stage = stageRef.current;
    const canvas = freezeCanvasRef.current;
    if (!stage || !canvas) return;

    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // Attempt to snapshot the primary <video> or <img> inside the stage
    const mediaEl = stage.querySelector('video, img') as
      | HTMLVideoElement
      | HTMLImageElement
      | null;

    if (mediaEl) {
      try {
        const elRect = mediaEl.getBoundingClientRect();
        const naturalW =
          mediaEl instanceof HTMLVideoElement ? mediaEl.videoWidth : mediaEl.naturalWidth;
        const naturalH =
          mediaEl instanceof HTMLVideoElement ? mediaEl.videoHeight : mediaEl.naturalHeight;

        if (naturalW > 0 && naturalH > 0) {
          let drawX = 0;
          let drawY = 0;
          let drawW = w;
          let drawH = h;

          if (scaling === 'contain') {
            const ratio = Math.min(w / naturalW, h / naturalH);
            drawW = naturalW * ratio;
            drawH = naturalH * ratio;
            drawX = (w - drawW) / 2;
            drawY = (h - drawH) / 2;
            ctx.drawImage(mediaEl, drawX, drawY, drawW, drawH);
          } else if (scaling === 'cover') {
            const ratio = Math.max(w / naturalW, h / naturalH);
            drawW = naturalW * ratio;
            drawH = naturalH * ratio;
            drawX = (w - drawW) / 2;
            drawY = (h - drawH) / 2;
            ctx.drawImage(mediaEl, drawX, drawY, drawW, drawH);
          } else {
            ctx.drawImage(mediaEl, 0, 0, w, h);
          }
          if (elRect.width > 0) {
            setFrozenSnapshotActive(true);
            return;
          }
        }
      } catch {
        // Fallback if canvas tainted or element not ready
      }
    }

    setFrozenSnapshotActive(false);
  }, [freeze, scaling]);

  const allowAudio =
    role === 'output' && !blackout && !masterMuted && Boolean(source && !source.muted);
  const effectiveVolume = source ? masterVolume * source.volume : masterVolume;
  const fadeStyle: React.CSSProperties =
    transitionType === 'fade'
      ? { transition: `opacity ${transitionDurationMs}ms ease-in-out` }
      : {};

  return (
    <div ref={stageRef} className="relative h-full w-full overflow-hidden bg-black">
      {/* Previous Source during Fade */}
      {prevSource ? (
        <div
          className="absolute inset-0"
          style={{
            ...fadeStyle,
            opacity: fadeInActive ? 0 : 1,
          }}
        >
          <SourceRenderer
            source={prevSource}
            role={role}
            scaling={scaling}
            timer={timer}
            shouldPlayAudio={false}
            volume={0}
            refreshNonce={refreshNonce}
          />
        </div>
      ) : null}

      {/* Current Source */}
      {source ? (
        <div
          className="absolute inset-0"
          style={{
            ...fadeStyle,
            opacity: prevSource ? (fadeInActive ? 1 : 0) : 1,
          }}
        >
          <SourceRenderer
            source={source}
            role={role}
            scaling={scaling}
            timer={timer}
            shouldPlayAudio={allowAudio}
            volume={effectiveVolume}
            onMediaEnded={onMediaEnded}
            refreshNonce={refreshNonce}
          />
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-black text-sm text-zinc-600">
          ไม่มี Source ที่เลือก
        </div>
      )}

      {/* Freeze Frame Canvas */}
      <canvas
        ref={freezeCanvasRef}
        className={`pointer-events-none absolute inset-0 z-30 h-full w-full ${
          freeze && frozenSnapshotActive ? 'block' : 'hidden'
        }`}
      />

      {/* DSK Overlays */}
      {showOverlays ? <OverlayLayer overlays={overlays} timer={timer} /> : null}

      {/* Blackout Curtain */}
      <div
        className="pointer-events-none absolute inset-0 z-40 bg-black"
        style={{
          ...fadeStyle,
          opacity: blackout ? 1 : 0,
        }}
      />
    </div>
  );
};
