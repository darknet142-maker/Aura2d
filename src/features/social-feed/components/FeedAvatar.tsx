import React from 'react';

const SIZE_CLASS = {
  sm: 'w-7 h-7 text-[10px]',
  md: 'w-9 h-9 text-xs',
  lg: 'w-12 h-12 text-sm',
} as const;

export interface FeedAvatarProps {
  initials: string;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
}

export const FeedAvatar: React.FC<FeedAvatarProps> = ({ initials, size = 'md', className = '' }) => (
  <span
    aria-hidden="true"
    className={`${SIZE_CLASS[size]} shrink-0 rounded-full bg-[#1A2030] text-[#C9CED9] font-medium flex items-center justify-center select-none ${className}`}
  >
    {initials.slice(0, 2).toUpperCase()}
  </span>
);
