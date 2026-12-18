import React from 'react';
import { Reaction } from '../types';

interface ReactionsOverlayProps {
  reactions: Reaction[];
}

export const ReactionsOverlay: React.FC<ReactionsOverlayProps> = ({ reactions }) => {
  if (reactions.length === 0) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden z-20"
      aria-hidden="true"
    >
      {reactions.map((reaction) => {
        const leftPercent = reaction.offsetX ?? 50;
        return (
          <div
            key={reaction.id}
            style={{ left: `${leftPercent}%` }}
            className="animate-float-reaction absolute bottom-8 -translate-x-1/2 flex flex-col items-center gap-1"
          >
            <span className="text-2xl leading-none">{reaction.emoji}</span>
            <span className="rounded-md bg-[#111113] border border-[#27272A] px-1.5 py-0.5 text-[10px] font-medium text-[#FAFAFA] whitespace-nowrap">
              {reaction.senderName}
            </span>
          </div>
        );
      })}
    </div>
  );
};
