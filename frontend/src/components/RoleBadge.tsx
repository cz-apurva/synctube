import React from 'react';
import { Role } from '../types';

interface RoleBadgeProps {
  role: Role;
  compact?: boolean;
}

const ROLE_STYLES: Record<Role, { label: string; classes: string }> = {
  host: {
    label: 'HOST',
    classes: 'bg-[#2A220D] border-[#5A4614] text-[#FACC15]',
  },
  moderator: {
    label: 'MOD',
    classes: 'bg-[#0E2233] border-[#1E4D73] text-[#38BDF8]',
  },
  participant: {
    label: 'PARTICIPANT',
    classes: 'bg-[#18181B] border-[#27272A] text-[#A1A1AA]',
  },
  viewer: {
    label: 'VIEWER',
    classes: 'bg-[#18181B] border-[#27272A] text-[#A1A1AA]',
  },
};

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role, compact = false }) => {
  const style = ROLE_STYLES[role];
  return (
    <span
      className={`inline-flex items-center border rounded-md px-1.5 font-mono font-medium uppercase tracking-wider shrink-0 tabular-nums ${
        compact ? 'text-[10px] leading-4' : 'text-[11px] leading-4 py-0.5'
      } ${style.classes}`}
    >
      {style.label}
    </span>
  );
};
