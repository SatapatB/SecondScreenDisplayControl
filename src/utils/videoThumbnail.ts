import { toMediaUrl } from './mediaUrl';

const thumbnailCache = new Map<string, string>();
const inFlightPromises = new Map<string, Promise<string>>();

const MAX_CONCURRENT = 2;
let activeCount = 0;
const waitQueue: Array<() => void> = [];

function runWithLimit<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = () => {
      activeCount += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeCount -= 1;
          const next = waitQueue.shift();
          if (next) next();
        });
    };

    if (activeCount < MAX_CONCURRENT) {
      start();
    } else {
      waitQueue.push(start);
    }
  });
}

function captureFrameFromVideo(filePath: string): Promise<string> {
  return new Promise((resolve) => {
    const srcUrl = toMediaUrl(filePath);
    if (!srcUrl) {
      resolve('');
      return;
    }

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.crossOrigin = 'anonymous';

    let settled = false;
    let timeoutId = 0;

    const finish = (dataUrl: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // Ignore cleanup errors
      }
      resolve(dataUrl);
    };

    const drawFrame = () => {
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish('');
          return;
        }
        const maxWidth = 320;
        const maxHeight = 180;
        const scale = Math.min(maxWidth / vw, maxHeight / vh, 1);
        const w = Math.max(1, Math.round(vw * scale));
        const h = Math.max(1, Math.round(vh * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('');
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        finish(dataUrl);
      } catch {
        finish('');
      }
    };

    timeoutId = window.setTimeout(() => {
      finish('');
    }, 5000);

    video.onerror = () => finish('');

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const targetTime = dur > 0 ? Math.min(0.5, dur * 0.15) : 0;
      if (targetTime > 0.02) {
        video.onseeked = drawFrame;
        try {
          video.currentTime = targetTime;
        } catch {
          video.onloadeddata = drawFrame;
        }
      } else {
        video.onloadeddata = drawFrame;
      }
    };

    video.src = srcUrl;
  });
}

export function getCachedVideoThumbnail(filePath: string): string | undefined {
  return thumbnailCache.get(filePath);
}

export function getVideoThumbnail(filePath: string): Promise<string> {
  if (!filePath) return Promise.resolve('');
  const cached = thumbnailCache.get(filePath);
  if (cached !== undefined) {
    return Promise.resolve(cached);
  }

  const existing = inFlightPromises.get(filePath);
  if (existing) {
    return existing;
  }

  const promise = runWithLimit(() => captureFrameFromVideo(filePath))
    .then((dataUrl) => {
      thumbnailCache.set(filePath, dataUrl);
      return dataUrl;
    })
    .finally(() => {
      inFlightPromises.delete(filePath);
    });

  inFlightPromises.set(filePath, promise);
  return promise;
}
