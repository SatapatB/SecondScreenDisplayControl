import React, { useEffect, useState } from 'react';
import { Film, Image as ImageIcon } from 'lucide-react';
import { toMediaUrl } from '../utils/mediaUrl';
import { getCachedVideoThumbnail, getVideoThumbnail } from '../utils/videoThumbnail';

interface MediaThumbnailProps {
  path: string;
  kind: 'video' | 'image';
  alt: string;
  objectClass?: string;
  className?: string;
}

export const MediaThumbnail: React.FC<MediaThumbnailProps> = ({
  path,
  kind,
  alt,
  objectClass = 'object-cover',
  className = '',
}) => {
  const [thumbUrl, setThumbUrl] = useState<string | undefined>(() =>
    kind === 'video' ? getCachedVideoThumbnail(path) : undefined
  );

  useEffect(() => {
    if (kind !== 'video' || !path) {
      setThumbUrl(undefined);
      return;
    }

    const cached = getCachedVideoThumbnail(path);
    if (cached !== undefined) {
      setThumbUrl(cached);
      return;
    }

    let cancelled = false;
    setThumbUrl(undefined);

    void getVideoThumbnail(path).then((url) => {
      if (!cancelled) {
        setThumbUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [path, kind]);

  if (kind === 'image') {
    const srcUrl = toMediaUrl(path);
    if (!srcUrl) {
      return (
        <div
          className={`flex items-center justify-center bg-[#0f1014] text-zinc-500 ${className}`}
        >
          <ImageIcon className="h-4 w-4" aria-hidden="true" />
        </div>
      );
    }

    return (
      <img
        src={srcUrl}
        alt={alt}
        loading="lazy"
        draggable={false}
        className={`select-none ${objectClass} ${className}`}
      />
    );
  }

  if (thumbUrl) {
    return (
      <img
        src={thumbUrl}
        alt={alt}
        draggable={false}
        className={`select-none ${objectClass} ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex items-center justify-center bg-[#0f1014] text-zinc-500 ${className}`}
    >
      <Film className="h-4 w-4" aria-hidden="true" />
    </div>
  );
};
