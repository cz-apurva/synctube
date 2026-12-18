import React, { useState } from 'react';
import { Check, Copy, Link, X } from 'lucide-react';
import { RoomSettings } from '../types';

interface ShareModalProps {
  isOpen: boolean;
  roomId: string;
  roomTitle: string;
  isHost: boolean;
  settings: RoomSettings;
  onClose: () => void;
  onUpdateSettings: (settings: Partial<RoomSettings>) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  roomId,
  roomTitle,
  isHost,
  settings,
  onClose,
  onUpdateSettings,
}) => {
  const [copiedField, setCopiedField] = useState<'link' | 'code' | null>(null);

  if (!isOpen) {
    return null;
  }

  const inviteUrl = `${window.location.origin}/room/${roomId}`;

  const handleCopy = async (value: string, field: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-md rounded-lg bg-[#111113] border border-[#27272A] p-4 space-y-4">
        <div className="flex items-start justify-between gap-3 pb-2 border-b border-[#27272A]">
          <div className="min-w-0">
            <h2 id="share-modal-title" className="text-sm font-semibold text-[#FAFAFA]">
              Share room
            </h2>
            <p className="text-xs text-[#71717A] mt-0.5 truncate">{roomTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#71717A] hover:text-[#FAFAFA] hover:bg-[#202024] transition-colors duration-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#A1A1AA]">Invite link</label>
            <div className="flex gap-2">
              <div className="flex-1 h-9 flex items-center gap-2 rounded-md bg-[#18181B] border border-[#27272A] px-2.5 text-xs text-[#FAFAFA] overflow-hidden">
                <Link className="w-3.5 h-3.5 text-[#71717A] shrink-0" strokeWidth={1.75} />
                <span className="truncate font-mono">{inviteUrl}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(inviteUrl, 'link')}
                className="inline-flex items-center gap-1.5 h-9 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] px-3 text-xs font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer shrink-0"
              >
                {copiedField === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#A1A1AA]">Room code</label>
            <div className="flex gap-2">
              <div className="flex-1 h-9 flex items-center rounded-md bg-[#18181B] border border-[#27272A] px-2.5 font-mono text-xs font-medium tracking-widest text-[#FAFAFA] tabular-nums">
                {roomId}
              </div>
              <button
                type="button"
                onClick={() => handleCopy(roomId, 'code')}
                className="inline-flex items-center gap-1.5 h-9 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] hover:border-[#3F3F46] px-3 text-xs font-medium text-[#FAFAFA] transition-colors duration-100 cursor-pointer shrink-0"
              >
                {copiedField === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" strokeWidth={2} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {isHost && (
          <div className="pt-3 border-t border-[#27272A] space-y-2">
            <p className="text-xs font-medium text-[#A1A1AA]">Room settings</p>

            <label className="flex items-center justify-between gap-3 rounded-md bg-[#18181B] border border-[#27272A] p-2.5 cursor-pointer hover:border-[#3F3F46] transition-colors duration-100">
              <div>
                <p className="text-xs font-medium text-[#FAFAFA]">Require join approval</p>
                <p className="text-[11px] text-[#71717A]">
                  New joiners wait until admitted by Host or Mod.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.requireJoinApproval}
                onChange={(e) =>
                  onUpdateSettings({ requireJoinApproval: e.target.checked })
                }
                className="h-4 w-4 accent-[#F4F4F5] cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between gap-3 rounded-md bg-[#18181B] border border-[#27272A] p-2.5">
              <div>
                <p className="text-xs font-medium text-[#FAFAFA]">Default join role</p>
                <p className="text-[11px] text-[#71717A]">
                  Assigned automatically on room entry.
                </p>
              </div>
              <select
                value={settings.defaultJoinRole}
                onChange={(e) =>
                  onUpdateSettings({
                    defaultJoinRole: e.target.value as 'viewer' | 'participant',
                  })
                }
                className="rounded-md bg-[#111113] border border-[#27272A] px-2 py-1 text-xs text-[#FAFAFA] focus:border-[#3F3F46] focus:outline-none cursor-pointer"
              >
                <option value="viewer">Viewer</option>
                <option value="participant">Participant</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
