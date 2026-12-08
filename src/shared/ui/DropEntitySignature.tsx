import React from 'react';

export interface DropEntitySignatureProps {
  className?: string;
  logoClassName?: string;
}

/**
 * Signature officielle unique de l'application :
 * [Logo DROP en mini], une entité de Mmedia Universe
 */
export const DropEntitySignature: React.FC<DropEntitySignatureProps> = ({
  className = 'text-[11px] text-[#8A93A8]',
  logoClassName = 'h-[11px] w-auto',
}) => (
  <span
    aria-label="DROP, une entité de Mmedia Universe"
    className={`inline-flex items-center justify-center gap-0.5 leading-none ${className}`}
  >
    <picture className="inline-flex items-center shrink-0">
      <source srcSet="/drop-logo.webp" type="image/webp" />
      <img
        src="/drop-logo.png"
        alt="DROP"
        decoding="async"
        draggable={false}
        className={`inline-block object-contain align-middle ${logoClassName}`}
      />
    </picture>
    <span>, une entité de Mmedia Universe</span>
  </span>
);
