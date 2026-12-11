import { useEffect, useState } from 'react';

interface StreamEntry {
  promise: Promise<MediaStream>;
  stream: MediaStream | null;
  refCount: number;
}

const streamCache = new Map<string, StreamEntry>();

function buildDesktopConstraints(sourceId: string): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: 'desktop',
        chromeMediaSourceId: sourceId,
        maxWidth: 1920,
        maxHeight: 1080,
        maxFrameRate: 60,
      },
    },
  } as unknown as MediaStreamConstraints;
}

async function acquireRawStream(
  kind: 'camera' | 'desktop' | 'browser',
  targetId: string,
  browserUrl?: string,
  zoomFactor?: number,
  fallbackName?: string
): Promise<MediaStream> {
  if (kind === 'camera') {
    const constraints: MediaStreamConstraints = {
      video: targetId
        ? {
            deviceId: { exact: targetId },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          }
        : {
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
      audio: false,
    };
    return navigator.mediaDevices.getUserMedia(constraints);
  }

  if (kind === 'browser') {
    const mediaSourceId = await window.ledApi.getBrowserStreamId(
      targetId,
      browserUrl || 'https://www.youtube.com',
      zoomFactor
    );
    const tabConstraints = {
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'tab',
          chromeMediaSourceId: mediaSourceId,
          maxWidth: 1920,
          maxHeight: 1080,
          maxFrameRate: 30,
        },
      },
    } as unknown as MediaStreamConstraints;
    return navigator.mediaDevices.getUserMedia(tabConstraints);
  }

  try {
    return await navigator.mediaDevices.getUserMedia(buildDesktopConstraints(targetId));
  } catch (firstErr) {
    if (!fallbackName) {
      throw firstErr;
    }
    const desiredKind = targetId.startsWith('screen:') ? 'screen' : 'window';
    const liveSources = await window.ledApi.listDesktopSources();
    const lowerFallback = fallbackName.toLowerCase();
    const matched =
      liveSources.find((s) => s.kind === desiredKind && s.name === fallbackName) ??
      liveSources.find(
        (s) => s.kind === desiredKind && s.name.toLowerCase().includes(lowerFallback)
      );
    if (!matched) {
      throw firstErr;
    }
    return navigator.mediaDevices.getUserMedia(buildDesktopConstraints(matched.id));
  }
}

export function useMediaStream(
  kind: 'camera' | 'desktop' | 'browser' | null,
  targetId: string | undefined,
  refreshNonce = 0,
  browserUrl?: string,
  zoomFactor?: number,
  fallbackName?: string
): { stream: MediaStream | null; error: string | null; loading: boolean } {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!kind || !targetId) {
      setStream(null);
      setError(null);
      setLoading(false);
      return;
    }

    const cacheKey = `${kind}:${targetId}:${refreshNonce}`;
    let cancelled = false;
    setLoading(true);
    setError(null);

    let entry = streamCache.get(cacheKey);
    if (!entry) {
      const promise = acquireRawStream(
        kind,
        targetId,
        browserUrl,
        zoomFactor,
        fallbackName
      ).then((s) => {
        const current = streamCache.get(cacheKey);
        if (current) {
          current.stream = s;
        }
        return s;
      });
      entry = { promise, stream: null, refCount: 0 };
      streamCache.set(cacheKey, entry);
    }

    entry.refCount += 1;

    let trackedStream: MediaStream | null = null;
    const handleTrackEnded = () => {
      if (cancelled) return;
      streamCache.delete(cacheKey);
      setStream(null);
      setError('สัญญาณภาพขาดหาย (หน้าต่างอาจถูกปิด) กดรีเฟรชเพื่อเชื่อมต่อใหม่');
      setLoading(false);
    };

    entry.promise
      .then((resolvedStream) => {
        if (cancelled) return;
        trackedStream = resolvedStream;
        resolvedStream.getVideoTracks().forEach((track) => {
          track.addEventListener('ended', handleTrackEnded);
        });
        setStream(resolvedStream);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        streamCache.delete(cacheKey);
        const msg = err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อสัญญาณภาพได้';
        setError(msg);
        setStream(null);
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (trackedStream) {
        trackedStream.getVideoTracks().forEach((track) => {
          track.removeEventListener('ended', handleTrackEnded);
        });
      }
      const current = streamCache.get(cacheKey);
      if (!current) return;
      current.refCount -= 1;
      if (current.refCount <= 0) {
        streamCache.delete(cacheKey);
        current.promise
          .then((s) => {
            s.getTracks().forEach((track) => track.stop());
          })
          .catch(() => {
            // Ignore cleanup errors on failed stream
          });
      }
    };
  }, [kind, targetId, refreshNonce]);

  return { stream, error, loading };
}
