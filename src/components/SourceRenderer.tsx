import React, { useEffect, useRef, useState } from 'react';
import type {
  DshowSourceConfig,
  ScalingMode,
  StreamSourceConfig,
  StudioSource,
  TimerState,
} from '../types/studio';
import { useMediaStream } from '../hooks/useMediaStream';
import { useWhepStream } from '../hooks/useWhepStream';
import { resolveMediaLoopMode, toMediaUrl } from '../utils/mediaUrl';
import { MediaThumbnail } from './MediaThumbnail';
import { TimerDisplay } from './TimerDisplay';

interface SourceRendererProps {
  source: StudioSource;
  role: 'thumbnail' | 'monitor' | 'output';
  scaling: ScalingMode;
  timer: TimerState;
  shouldPlayAudio: boolean;
  volume: number;
  onMediaEnded?: (sourceId: string) => void;
  refreshNonce?: number;
}

const SCALING_CLASS: Record<ScalingMode, string> = {
  contain: 'object-contain',
  cover: 'object-cover',
  fill: 'object-fill',
};

interface StreamViewportProps {
  config?: StreamSourceConfig;
  role: 'thumbnail' | 'monitor' | 'output';
  objectClass: string;
  shouldPlayAudio: boolean;
  volume: number;
  refreshNonce: number;
}

const StreamViewport: React.FC<StreamViewportProps> = ({
  config,
  role,
  objectClass,
  shouldPlayAudio,
  volume,
  refreshNonce,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamPath = (config?.streamPath || 'dji').trim().replace(/^\/+|\/+$/g, '') || 'dji';
  const { stream, state, error } = useWhepStream(streamPath, refreshNonce);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      void el.play().catch(() => {
        // Ignore autoplay rejection
      });
    }
  }, [stream]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !shouldPlayAudio;
    el.volume = Math.max(0, Math.min(1, volume));
  }, [shouldPlayAudio, volume, stream]);

  if (state === 'error' && error) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-black p-3 text-center">
        {role !== 'output' ? (
          <>
            <span className="text-xs font-medium text-red-400">MediaMTX ขัดข้อง</span>
            <span className="mt-1 line-clamp-2 max-w-[260px] text-[11px] text-zinc-400">
              {error}
            </span>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-black">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={!shouldPlayAudio}
        className={`h-full w-full bg-black ${objectClass}`}
      />
      {!stream ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 p-3 text-center">
          {role !== 'output' ? (
            <>
              <span className="text-xs font-medium text-zinc-200">
                {state === 'connecting'
                  ? 'กำลังเชื่อมต่อภาพสด...'
                  : state === 'starting'
                  ? 'กำลังเปิดเซิร์ฟเวอร์รับภาพ...'
                  : 'รอสัญญาณจากโดรน / มือถือ'}
              </span>
              <span className="mt-1 font-mono text-[10px] text-zinc-400">
                /{streamPath}
              </span>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

interface DshowViewportProps {
  sourceId: string;
  sourceName: string;
  config?: DshowSourceConfig;
  role: 'thumbnail' | 'monitor' | 'output';
  objectClass: string;
  refreshNonce: number;
}

const DshowViewport: React.FC<DshowViewportProps> = ({
  sourceId,
  sourceName,
  config,
  role,
  objectClass,
  refreshNonce,
}) => {
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const slotIdRef = useRef(`${role}-${Math.random().toString(36).slice(2, 7)}`);

  const deviceName = config?.deviceName ?? '';
  const crossbarPin = config?.crossbarPin ?? -1;
  const videoStandard = config?.videoStandard ?? 'auto';
  const deinterlace = config?.deinterlace ?? true;

  useEffect(() => {
    if (!deviceName.trim()) {
      setStreamUrl(null);
      setLoaded(false);
      setErrorMsg('ยังไม่ได้เลือกอุปกรณ์ Analog AV / DirectShow');
      return;
    }

    let cancelled = false;
    setLoaded(false);
    setErrorMsg(null);

    void window.ledApi
      .ensureDshowStream(sourceId, {
        deviceName,
        crossbarPin,
        videoStandard,
        deinterlace,
      })
      .then((res) => {
        if (cancelled) return;
        setStreamUrl(
          `${res.streamUrl}?r=${refreshNonce}&k=${encodeURIComponent(res.configKey)}&slot=${slotIdRef.current}`
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'ไม่สามารถเริ่มการรับภาพ DirectShow ได้'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [sourceId, deviceName, crossbarPin, videoStandard, deinterlace, refreshNonce]);

  // Poll session status while waiting for first frame so driver/pin errors show clearly
  useEffect(() => {
    if (!streamUrl || loaded || errorMsg) return;
    let cancelled = false;

    const timerId = window.setInterval(() => {
      void window.ledApi.getDshowStatus(sourceId).then((st) => {
        if (cancelled) return;
        if (st.status === 'error' && st.error) {
          setErrorMsg(st.error);
        }
      });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timerId);
    };
  }, [sourceId, streamUrl, loaded, errorMsg]);

  if (errorMsg) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-black p-3 text-center">
        <span
          className={`text-xs font-medium ${
            role === 'output' ? 'text-black' : 'text-red-400'
          }`}
        >
          {role === 'output' ? '' : 'ไม่พบสัญญาณภาพ'}
        </span>
        {role !== 'output' ? (
          <span className="mt-1 line-clamp-2 max-w-[260px] text-[11px] text-zinc-400">
            {errorMsg}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-black">
      {streamUrl ? (
        <img
          key={streamUrl}
          src={streamUrl}
          alt={sourceName}
          draggable={false}
          onLoad={() => {
            setLoaded(true);
            setErrorMsg(null);
          }}
          onError={() => {
            setLoaded(false);
            void window.ledApi.getDshowStatus(sourceId).then((st) => {
              if (st.status === 'starting') {
                setErrorMsg(null);
                return;
              }
              setErrorMsg(st.error ?? 'การเชื่อมต่อสัญญาณ Analog AV ขาดหาย กดรีเฟรชเพื่อลองใหม่');
            });
          }}
          className={`h-full w-full bg-black ${objectClass} select-none`}
        />
      ) : null}
      {!loaded && role !== 'output' ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/75 text-xs text-zinc-300">
          กำลังเชื่อมต่อการ์ด Analog AV...
        </div>
      ) : null}
    </div>
  );
};

export const SourceRenderer: React.FC<SourceRendererProps> = ({
  source,
  role,
  scaling,
  timer,
  shouldPlayAudio,
  volume,
  onMediaEnded,
  refreshNonce = 0,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamVideoRef = useRef<HTMLVideoElement>(null);

  const streamKind =
    source.type === 'camera'
      ? 'camera'
      : source.type === 'desktop'
      ? 'desktop'
      : source.type === 'browser'
      ? 'browser'
      : null;

  const streamTargetId =
    source.type === 'camera'
      ? source.camera?.deviceId
      : source.type === 'desktop'
      ? source.desktop?.desktopSourceId
      : source.type === 'browser'
      ? source.id
      : undefined;

  const browserUrl = source.browser?.url ?? '';
  const browserZoom = source.browser?.zoomFactor ?? 1;
  const fallbackName =
    source.type === 'desktop'
      ? source.desktop?.sourceName
      : source.type === 'camera'
      ? source.camera?.deviceLabel
      : undefined;

  const { stream, error: streamError, loading: streamLoading } = useMediaStream(
    streamKind,
    streamTargetId,
    refreshNonce,
    browserUrl,
    browserZoom,
    fallbackName
  );

  // Attach MediaStream to <video> for camera, desktop capture, and single-instance browser tab
  useEffect(() => {
    const el = streamVideoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      void el.play().catch(() => {
        // Ignore autoplay rejection
      });
    }
  }, [stream]);

  // Sync video audio & play/pause for media playlist
  const mediaState = source.media;
  const currentItem =
    mediaState && mediaState.items.length > 0
      ? mediaState.items[mediaState.currentIndex % mediaState.items.length]
      : undefined;

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !currentItem || currentItem.kind !== 'video') return;
    el.muted = !shouldPlayAudio;
    el.volume = Math.max(0, Math.min(1, volume));
  }, [shouldPlayAudio, volume, currentItem?.id]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !mediaState || !currentItem || currentItem.kind !== 'video') return;
    if (mediaState.isPlaying) {
      void el.play().catch(() => {
        // Ignore autoplay promise rejection
      });
    } else {
      el.pause();
    }
  }, [mediaState?.isPlaying, currentItem?.id, currentItem?.path]);

  const objectClass = SCALING_CLASS[scaling];

  if (source.type === 'timer') {
    return (
      <TimerDisplay
        timer={timer}
        mode="fullscreen"
        backgroundColor={source.timerConfig?.backgroundColor ?? '#000000'}
        label={role === 'thumbnail' ? '' : source.timerConfig?.label ?? ''}
      />
    );
  }

  if (source.type === 'media') {
    if (!currentItem) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-black text-xs text-slate-400">
          ยังไม่มีไฟล์สื่อใน Playlist
        </div>
      );
    }

    const srcUrl = toMediaUrl(currentItem.path);
    const loopMode = resolveMediaLoopMode(mediaState);
    const shouldLoopVideo =
      loopMode === 'one' || (loopMode === 'all' && (mediaState?.items.length ?? 0) === 1);

    if (currentItem.kind === 'image') {
      return (
        <img
          src={srcUrl}
          alt={currentItem.name}
          draggable={false}
          className={`h-full w-full bg-black ${objectClass} select-none`}
        />
      );
    }

    if (role === 'thumbnail') {
      return (
        <MediaThumbnail
          path={currentItem.path}
          kind="video"
          alt={currentItem.name}
          objectClass={objectClass}
          className="h-full w-full bg-black"
        />
      );
    }

    return (
      <video
        key={`${currentItem.id}-${role}`}
        ref={videoRef}
        src={srcUrl}
        autoPlay={mediaState?.isPlaying ?? true}
        loop={shouldLoopVideo}
        muted={!shouldPlayAudio}
        playsInline
        onEnded={() => {
          if (onMediaEnded) {
            onMediaEnded(source.id);
          }
        }}
        className={`h-full w-full bg-black ${objectClass}`}
      />
    );
  }

  if (source.type === 'dshow') {
    return (
      <DshowViewport
        sourceId={source.id}
        sourceName={source.name}
        config={source.dshow}
        role={role}
        objectClass={objectClass}
        refreshNonce={refreshNonce}
      />
    );
  }

  if (source.type === 'stream') {
    return (
      <StreamViewport
        config={source.stream}
        role={role}
        objectClass={objectClass}
        shouldPlayAudio={shouldPlayAudio}
        volume={volume}
        refreshNonce={refreshNonce}
      />
    );
  }

  if (source.type === 'camera' || source.type === 'desktop' || source.type === 'browser') {
    if (source.type === 'browser' && !browserUrl) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-black text-xs text-zinc-400">
          ยังไม่ได้ระบุ URL
        </div>
      );
    }

    if (streamError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-black p-3 text-center">
          <span
            className={`text-xs font-medium ${
              role === 'output' ? 'text-zinc-700' : 'text-red-400'
            }`}
          >
            ไม่พบสัญญาณภาพ
          </span>
          {role !== 'output' ? (
            <span className="mt-1 line-clamp-2 max-w-[260px] text-[11px] text-zinc-400">
              {streamError || 'หากหน้าต่างหรืออุปกรณ์ถูกปิด/เปิดใหม่ กดปุ่มแก้ไขเพื่อเลือกอีกครั้ง'}
            </span>
          ) : null}
        </div>
      );
    }

    return (
      <div className="relative h-full w-full bg-black">
        <video
          ref={streamVideoRef}
          autoPlay
          muted
          playsInline
          className={`h-full w-full bg-black ${objectClass}`}
        />
        {streamLoading && !stream ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/75 text-xs text-slate-300">
            กำลังเชื่อมต่อสัญญาณ...
          </div>
        ) : null}
      </div>
    );
  }

  return null;
};
