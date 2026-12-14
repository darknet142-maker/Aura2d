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
  className = 'text-[9.5px] text-[#5E6582]',
  logoClassName = 'h-[8.5px] w-auto',
}) => (
  <span
    aria-label="DROP, une entité de Mmedia Universe"
    className={`inline-flex items-center justify-center gap-0.5 leading-none tracking-[0.015em] ${className}`}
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
