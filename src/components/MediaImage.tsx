import React, { useState } from 'react';
import { Scissors, Sparkles } from 'lucide-react';

interface MediaImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  variant?: 'salon' | 'product';
}

export const MediaImage: React.FC<MediaImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
  variant = 'salon',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F4ECE7] via-[#FAF6F3] to-[#EFE5DF] text-stone-500 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        {variant === 'product' ? (
          <Sparkles className="w-7 h-7 text-[#D93848]/60 mb-1.5" strokeWidth={1.5} />
        ) : (
          <Scissors className="w-7 h-7 text-[#D93848]/60 mb-1.5" strokeWidth={1.5} />
        )}
        {fallbackLabel && (
          <span className="px-3 text-center text-xs font-medium text-stone-600 line-clamp-2">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
