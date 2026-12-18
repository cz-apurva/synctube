import React, { useEffect, useRef, useState } from 'react';
import { Crown, Eye, MoreHorizontal, Shield, UserCheck, UserMinus } from 'lucide-react';
import { Participant, Role } from '../types';
import { RoleBadge } from './RoleBadge';

interface ParticipantListProps {
  participants: Participant[];
  selfId: string;
  selfRole: Role;
  onAssignRole: (targetParticipantId: string, role: Exclude<Role, 'host'>) => void;
  onTransferHost: (targetParticipantId: string) => void;
  onKickParticipant: (targetParticipantId: string) => void;
}

export const ParticipantList: React.FC<ParticipantListProps> = ({
  participants,
  selfId,
  selfRole,
  onAssignRole,
  onTransferHost,
  onKickParticipant,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const isHost = selfRole === 'host';
  const isModerator = selfRole === 'moderator';

  useEffect(() => {
    if (!openMenuId) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuId(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  return (
    <div ref={menuContainerRef} className="flex-1 overflow-y-auto">
      {participants.map((p) => {
        const isSelf = p.id === selfId;
        const canChangeRole =
          !isSelf &&
          p.role !== 'host' &&
          (isHost || (isModerator && p.role !== 'moderator'));
        const canTransfer = isHost && !isSelf;
        const canKick =
          !isSelf &&
          p.role !== 'host' &&
          (isHost || (isModerator && (p.role === 'participant' || p.role === 'viewer')));

        const hasActions = canChangeRole || canTransfer || canKick;
        const menuOpen = openMenuId === p.id;

        return (
          <div
            key={p.id}
            className="relative flex items-center justify-between gap-2 py-2 px-3 border-b border-[#1E1E22] hover:bg-[#202024] transition-colors duration-100"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-7 w-7 rounded-full bg-[#18181B] border border-[#27272A] flex items-center justify-center text-[11px] font-mono font-medium text-[#FAFAFA] shrink-0">
                {p.username.slice(0, 2).toUpperCase()}
              </div>
              <p className="text-[13px] font-medium text-[#FAFAFA] truncate">
                {p.username}
                {isSelf && (
                  <span className="ml-1.5 text-[11px] font-normal text-[#71717A]">(you)</span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <RoleBadge role={p.role} compact />

              {hasActions && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenuId(menuOpen ? null : p.id)}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#71717A] hover:text-[#FAFAFA] hover:bg-[#18181B] transition-colors duration-100 cursor-pointer"
                    aria-label={`Actions for ${p.username}`}
                    aria-expanded={menuOpen}
                  >
                    <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 top-8 z-30 w-44 rounded-lg bg-[#18181B] border border-[#3F3F46] py-1">
                      {canChangeRole && isHost && p.role !== 'moderator' && (
                        <button
                          type="button"
                          onClick={() => {
                            onAssignRole(p.id, 'moderator');
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#FAFAFA] hover:bg-[#202024] transition-colors duration-100 cursor-pointer text-left"
                        >
                          <Shield className="w-3.5 h-3.5 text-[#38BDF8]" strokeWidth={1.75} />
                          <span>Make Moderator</span>
                        </button>
                      )}

                      {canChangeRole && p.role !== 'participant' && (
                        <button
                          type="button"
                          onClick={() => {
                            onAssignRole(p.id, 'participant');
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#FAFAFA] hover:bg-[#202024] transition-colors duration-100 cursor-pointer text-left"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                          <span>Make Participant</span>
                        </button>
                      )}

                      {canChangeRole && p.role !== 'viewer' && (
                        <button
                          type="button"
                          onClick={() => {
                            onAssignRole(p.id, 'viewer');
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#FAFAFA] hover:bg-[#202024] transition-colors duration-100 cursor-pointer text-left"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
                          <span>Set Viewer</span>
                        </button>
                      )}

                      {canTransfer && (
                        <button
                          type="button"
                          onClick={() => {
                            onTransferHost(p.id);
                            setOpenMenuId(null);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#FACC15] hover:bg-[#202024] transition-colors duration-100 cursor-pointer text-left"
                        >
                          <Crown className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Transfer Host</span>
                        </button>
                      )}

                      {canKick && (
                        <>
                          <div className="my-1 border-t border-[#27272A]" />
                          <button
                            type="button"
                            onClick={() => {
                              onKickParticipant(p.id);
                              setOpenMenuId(null);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[#FF0033] hover:bg-[#202024] transition-colors duration-100 cursor-pointer text-left"
                          >
                            <UserMinus className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Remove</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
