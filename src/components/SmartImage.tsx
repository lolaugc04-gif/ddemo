import { useEffect, useState } from 'react';
import { ImageOff, Package } from 'lucide-react';
import { normalizeImageUrl } from '../utils/imageUrl';

interface SmartImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  compact?: boolean;
}

export function SmartImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
  compact = false,
}: SmartImageProps) {
  const normalized = src ? normalizeImageUrl(src) : '';
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [normalized]);

  if (!normalized || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className="w-full h-full flex flex-col items-center justify-center gap-2 bg-surface-container text-on-surface-variant p-4 text-center"
      >
        {failed ? (
          <ImageOff className={compact ? 'w-4 h-4 text-outline' : 'w-8 h-8 text-outline'} aria-hidden="true" />
        ) : (
          <Package className={compact ? 'w-4 h-4 text-primary/70' : 'w-8 h-8 text-primary/70'} aria-hidden="true" />
        )}
        {!compact && fallbackLabel && (
          <span className="text-[12px] leading-[16px] text-on-surface-variant/80 line-clamp-2">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={normalized}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
