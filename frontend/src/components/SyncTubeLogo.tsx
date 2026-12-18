import React from 'react';

interface SyncTubeLogoProps {
  size?: 'sm' | 'lg';
}

export const SyncTubeLogo: React.FC<SyncTubeLogoProps> = ({ size = 'sm' }) => {
  const iconPx = size === 'sm' ? 20 : 28;
  const textClass = size === 'sm' ? 'text-[14px]' : 'text-[18px]';

  return (
    <span className="inline-flex items-center gap-2 select-none">
      <svg
        width={iconPx}
        height={iconPx}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Dual staggered stream tracks */}
        <rect
          x="2.5"
          y="5.5"
          width="13"
          height="5"
          rx="2"
          stroke="#FAFAFA"
          strokeWidth="2"
        />
        <rect
          x="8.5"
          y="13.5"
          width="13"
          height="5"
          rx="2"
          stroke="#FAFAFA"
          strokeWidth="2"
        />
        {/* Shared vertical sync cursor line & alignment node */}
        <line
          x1="12"
          y1="2.5"
          x2="12"
          y2="21.5"
          stroke="#22C55E"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="1.75" fill="#22C55E" />
      </svg>

      <span className={`${textClass} font-semibold tracking-[-0.03em] leading-none`}>
        <span className="text-[#FAFAFA]">Sync</span>
        <span className="text-[#A1A1AA]">Tube</span>
      </span>
    </span>
  );
};
