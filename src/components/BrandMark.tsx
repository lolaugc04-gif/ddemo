import { Package } from 'lucide-react';
import { SmartImage } from './SmartImage';

interface BrandMarkProps {
  subtitle: string;
  brandName?: string;
  logoUrl?: string;
  onClick?: () => void;
}

export function BrandMark({
  subtitle,
  brandName = 'DOMODACHI SHOP',
  logoUrl,
  onClick,
}: BrandMarkProps) {
  const content = (
    <div className="flex items-center gap-2">
      <span className="w-10 h-10 rounded-md bg-primary text-on-primary inline-flex items-center justify-center shrink-0 overflow-hidden">
        {logoUrl ? (
          <SmartImage
            src={logoUrl}
            alt={brandName}
            compact
            className="w-full h-full object-cover"
          />
        ) : (
          <Package className="w-[22px] h-[22px]" strokeWidth={2} aria-hidden="true" />
        )}
      </span>
      <div className="flex flex-col text-left">
        <span className="font-title text-[16px] leading-[24px] font-semibold text-on-surface tracking-[0px] whitespace-nowrap">
          {brandName}
        </span>
        <span className="font-label text-[12px] leading-[14px] tracking-[0.2px] font-semibold text-primary whitespace-nowrap">
          {subtitle}
        </span>
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
}
