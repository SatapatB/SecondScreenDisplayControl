import type { MediaLoopMode, PickedMediaFile, StudioSource } from '../types/studio';

const VIDEO_EXTENSIONS = /\.(mp4|mov|webm|mkv|avi|m4v)$/i;
const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;

export function resolveMediaLoopMode(media?: StudioSource['media']): MediaLoopMode {
  if (!media) return 'off';
  if (media.loopMode === 'one' || media.loopMode === 'all' || media.loopMode === 'off') {
    return media.loopMode;
  }
  if (!media.loop) return 'off';
  if (media.items.length <= 1 || !media.autoAdvance) return 'one';
  return 'all';
}

export function applyMediaLoopMode(
  media: NonNullable<StudioSource['media']>,
  mode: MediaLoopMode
): NonNullable<StudioSource['media']> {
  return {
    ...media,
    loopMode: mode,
    loop: mode !== 'off',
    autoAdvance: mode === 'all',
  };
}

export function toMediaUrl(filePath: string): string {
  if (!filePath) return '';
  if (/^(media|https?|data|blob):/i.test(filePath)) {
    return filePath;
  }
  const normalized = filePath.replace(/\\/g, '/');
  const trimmed = normalized.startsWith('/') ? normalized.slice(1) : normalized;
  const encoded = trimmed
    .split('/')
    .map((segment, index) => {
      if (index === 0 && /^[A-Za-z]:$/.test(segment)) {
        return segment;
      }
      return encodeURIComponent(segment);
    })
    .join('/');
  return `media://local/${encoded}`;
}

export function extractDroppedMediaFiles(fileList: FileList | File[]): PickedMediaFile[] {
  const files = Array.from(fileList);
  const results: PickedMediaFile[] = [];

  for (const file of files) {
    let resolvedPath = '';
    try {
      resolvedPath = window.ledApi.getPathForFile(file);
    } catch {
      resolvedPath = '';
    }
    if (!resolvedPath) continue;

    if (VIDEO_EXTENSIONS.test(resolvedPath)) {
      results.push({ path: resolvedPath, name: file.name, kind: 'video' });
    } else if (IMAGE_EXTENSIONS.test(resolvedPath)) {
      results.push({ path: resolvedPath, name: file.name, kind: 'image' });
    }
  }

  return results;
}
