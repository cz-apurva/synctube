import React from 'react';
import { ApprovalRequest } from '../types';

interface ApprovalRequestsPanelProps {
  requests: ApprovalRequest[];
  canApprove: boolean;
  onResolveRequest: (requestId: string, approved: boolean) => void;
}

export const ApprovalRequestsPanel: React.FC<ApprovalRequestsPanelProps> = ({
  requests,
  canApprove,
  onResolveRequest,
}) => {
  if (requests.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <p className="text-xs text-[#71717A]">No pending requests.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-2">
      {requests.map((req) => {
        const isJoin = req.type === 'join';
        return (
          <div
            key={req.id}
            className="rounded-md bg-[#18181B] border border-[#27272A] p-2.5 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#FAFAFA] truncate">
                  {req.username}
                </p>
                <p className="text-xs text-[#A1A1AA]">
                  {isJoin ? 'Join room' : 'Playback control'}
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#71717A] shrink-0">
                {new Date(req.requestedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>

            {canApprove && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onResolveRequest(req.id, true)}
                  className="h-7 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] text-xs font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => onResolveRequest(req.id, false)}
                  className="h-7 rounded-md bg-transparent hover:bg-[#202024] border border-[#3F3F46] text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
