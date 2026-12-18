import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, LogOut, Share2 } from 'lucide-react';
import { ApprovalRequestsPanel } from '../components/ApprovalRequestsPanel';
import { ChatPanel } from '../components/ChatPanel';
import { ControlsBar } from '../components/ControlsBar';
import { ParticipantList } from '../components/ParticipantList';
import { RoleBadge } from '../components/RoleBadge';
import { ShareModal } from '../components/ShareModal';
import { SyncTubeLogo } from '../components/SyncTubeLogo';
import { YouTubePlayer, YouTubePlayerHandle } from '../components/YouTubePlayer';
import { getApiBaseUrl, useSocket } from '../hooks/useSocket';
import {
  ActionResponse,
  ApprovalRequest,
  ChatMessage,
  Participant,
  Reaction,
  Role,
  RoomSettings,
  RoomState,
  RoomSummary,
  VideoSyncState,
} from '../types';
import { saveRecentRoom } from '../utils/youtube';

interface RoomPageProps {
  roomId: string;
  initialRoom: RoomState | null;
  initialSelf: Participant | null;
  initialPendingInfo: {
    roomId: string;
    title: string;
    username: string;
    participantId: string;
  } | null;
  onExitToHome: (reason?: string) => void;
}

type SidebarTab = 'chat' | 'participants' | 'requests';

export const RoomPage: React.FC<RoomPageProps> = ({
  roomId,
  initialRoom,
  initialSelf,
  initialPendingInfo,
  onExitToHome,
}) => {
  const { socket, status } = useSocket();
  const playerRef = useRef<YouTubePlayerHandle | null>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);

  const [roomState, setRoomState] = useState<RoomState | null>(initialRoom);
  const [self, setSelf] = useState<Participant | null>(initialSelf);
  const [pendingInfo, setPendingInfo] = useState(initialPendingInfo);

  // Direct-link join form state when roomState and pendingInfo are null
  const [roomSummary, setRoomSummary] = useState<RoomSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(!initialRoom && !initialPendingInfo);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [joinUsername, setJoinUsername] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // Live playback UI state
  const [syncState, setSyncState] = useState<VideoSyncState | null>(() =>
    initialRoom
      ? {
          roomId: initialRoom.roomId,
          videoId: initialRoom.videoId,
          playState: initialRoom.playState,
          currentTime: initialRoom.currentTime,
          lastUpdatedAt: initialRoom.lastUpdatedAt,
          serverTime: initialRoom.serverTime,
        }
      : null,
  );
  const [uiCurrentTime, setUiCurrentTime] = useState(initialRoom?.currentTime ?? 0);
  const [uiDuration, setUiDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Sidebar, modals, toasts, reactions
  const [activeTab, setActiveTab] = useState<SidebarTab>('chat');
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Reaction[]>([]);

  const showToast = useCallback((message: string) => {
    setToastError(message);
    window.setTimeout(() => {
      setToastError((prev) => (prev === message ? null : prev));
    }, 4000);
  }, []);

  // Fetch room summary when visiting /room/:roomId directly
  useEffect(() => {
    if (roomState || pendingInfo) {
      setLoadingSummary(false);
      return;
    }

    let cancelled = false;
    setLoadingSummary(true);
    setSummaryError(null);

    const apiBase = getApiBaseUrl();
    fetch(`${apiBase}/api/rooms/${encodeURIComponent(roomId)}`)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? 'This watch party room does not exist or has ended.'
              : 'Could not load room details.',
          );
        }
        return (await res.json()) as RoomSummary;
      })
      .then((summary) => {
        if (!cancelled) {
          setRoomSummary(summary);
          setLoadingSummary(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSummaryError(err instanceof Error ? err.message : 'Room not found.');
          setLoadingSummary(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [roomId, roomState, pendingInfo]);

  // Bind Socket.IO real-time listeners
  useEffect(() => {
    const handleVideoSync = (nextSync: VideoSyncState) => {
      if (nextSync.roomId !== roomId) return;
      setSyncState(nextSync);
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              videoId: nextSync.videoId,
              playState: nextSync.playState,
              currentTime: nextSync.currentTime,
              lastUpdatedAt: nextSync.lastUpdatedAt,
              serverTime: nextSync.serverTime,
            }
          : prev,
      );
    };

    const handleParticipantsUpdated = (participants: Participant[]) => {
      setRoomState((prev) => (prev ? { ...prev, participants } : prev));
      setSelf((prevSelf) => {
        if (!prevSelf) return prevSelf;
        const updatedSelf = participants.find((p) => p.id === prevSelf.id);
        return updatedSelf ?? prevSelf;
      });
    };

    const handleRequestsUpdated = (pendingRequests: ApprovalRequest[]) => {
      setRoomState((prev) => (prev ? { ...prev, pendingRequests } : prev));
    };

    const handleChatMessage = (message: ChatMessage) => {
      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              chatMessages: [...prev.chatMessages, message].slice(-200),
            }
          : prev,
      );
    };

    const handleSettingsUpdated = (settings: RoomSettings) => {
      setRoomState((prev) => (prev ? { ...prev, settings } : prev));
    };

    const handleReactionReceived = (reaction: Reaction) => {
      const enriched: Reaction = {
        ...reaction,
        offsetX: 12 + Math.floor(Math.random() * 76),
      };
      setReactions((prev) => [...prev.slice(-24), enriched]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== enriched.id));
      }, 2300);
    };

    const handleJoinApproved = (payload: { room: RoomState; self: Participant }) => {
      setPendingInfo(null);
      setRoomState(payload.room);
      setSelf(payload.self);
      saveRecentRoom(payload.room.roomId, payload.room.title);
      setSyncState({
        roomId: payload.room.roomId,
        videoId: payload.room.videoId,
        playState: payload.room.playState,
        currentTime: payload.room.currentTime,
        lastUpdatedAt: payload.room.lastUpdatedAt,
        serverTime: payload.room.serverTime,
      });
    };

    const handleJoinRejected = (payload: { roomId: string; reason: string }) => {
      if (payload.roomId === roomId) {
        onExitToHome(payload.reason);
      }
    };

    const handleKicked = (payload: { roomId: string; reason: string }) => {
      if (payload.roomId === roomId) {
        onExitToHome(payload.reason);
      }
    };

    const handleErrorMessage = (payload: { message: string }) => {
      showToast(payload.message);
    };

    socket.on('video:sync', handleVideoSync);
    socket.on('participants:updated', handleParticipantsUpdated);
    socket.on('requests:updated', handleRequestsUpdated);
    socket.on('chat:message', handleChatMessage);
    socket.on('room:settings_updated', handleSettingsUpdated);
    socket.on('reaction:received', handleReactionReceived);
    socket.on('room:join_approved', handleJoinApproved);
    socket.on('room:join_rejected', handleJoinRejected);
    socket.on('room:kicked', handleKicked);
    socket.on('error:message', handleErrorMessage);

    return () => {
      socket.off('video:sync', handleVideoSync);
      socket.off('participants:updated', handleParticipantsUpdated);
      socket.off('requests:updated', handleRequestsUpdated);
      socket.off('chat:message', handleChatMessage);
      socket.off('room:settings_updated', handleSettingsUpdated);
      socket.off('reaction:received', handleReactionReceived);
      socket.off('room:join_approved', handleJoinApproved);
      socket.off('room:join_rejected', handleJoinRejected);
      socket.off('room:kicked', handleKicked);
      socket.off('error:message', handleErrorMessage);
    };
  }, [socket, roomId, onExitToHome, showToast]);

  // Automatic rejoin on Socket.IO reconnect
  useEffect(() => {
    const handleReconnect = () => {
      if (!self) return;
      socket.emit(
        'room:join',
        {
          roomId,
          username: self.username,
          participantId: self.id,
        },
        (
          res: ActionResponse<
            | { status: 'joined'; room: RoomState; self: Participant }
            | { status: 'pending'; roomId: string; requestId: string; participantId: string; title: string }
          >,
        ) => {
          if (res.ok && res.data?.status === 'joined') {
            setRoomState(res.data.room);
            setSelf(res.data.self);
            setSyncState({
              roomId: res.data.room.roomId,
              videoId: res.data.room.videoId,
              playState: res.data.room.playState,
              currentTime: res.data.room.currentTime,
              lastUpdatedAt: res.data.room.lastUpdatedAt,
              serverTime: res.data.room.serverTime,
            });
          }
        },
      );
    };

    socket.io.on('reconnect', handleReconnect);
    return () => {
      socket.io.off('reconnect', handleReconnect);
    };
  }, [socket, roomId, self]);

  // Track browser fullscreen changes
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const canControl = useMemo(() => {
    if (!self) return false;
    return self.role === 'host' || self.role === 'moderator' || self.role === 'participant';
  }, [self]);

  const canApprove = useMemo(() => {
    if (!self) return false;
    return self.role === 'host' || self.role === 'moderator';
  }, [self]);

  const hasPendingControlRequest = useMemo(() => {
    if (!roomState || !self) return false;
    return roomState.pendingRequests.some(
      (req) => req.participantId === self.id && req.type === 'control',
    );
  }, [roomState, self]);

  // Keyboard shortcuts: Space (Play/Pause for controllers), M (Mute), Esc (Close modal)
  useEffect(() => {
    if (!roomState || !syncState) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && shareOpen) {
        setShareOpen(false);
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space' && canControl && !shareOpen) {
        e.preventDefault();
        if (syncState.playState === 'playing') {
          playerRef.current?.pause();
        } else {
          playerRef.current?.play();
        }
      } else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        playerRef.current?.toggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [roomState, syncState, canControl, shareOpen]);

  const handleDirectJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    const trimmed = joinUsername.trim();
    if (!trimmed) {
      setJoinError('Display name is required.');
      return;
    }

    setJoining(true);
    socket.emit(
      'room:join',
      { roomId, username: trimmed },
      (
        res: ActionResponse<
          | { status: 'joined'; room: RoomState; self: Participant }
          | { status: 'pending'; roomId: string; requestId: string; participantId: string; title: string }
        >,
      ) => {
        setJoining(false);
        if (!res.ok || !res.data) {
          setJoinError(res.error ?? 'Unable to join room.');
          return;
        }
        if (res.data.status === 'pending') {
          setPendingInfo({
            roomId: res.data.roomId,
            title: res.data.title,
            username: trimmed,
            participantId: res.data.participantId,
          });
        } else {
          setRoomState(res.data.room);
          setSelf(res.data.self);
          saveRecentRoom(res.data.room.roomId, res.data.room.title);
          setSyncState({
            roomId: res.data.room.roomId,
            videoId: res.data.room.videoId,
            playState: res.data.room.playState,
            currentTime: res.data.room.currentTime,
            lastUpdatedAt: res.data.room.lastUpdatedAt,
            serverTime: res.data.room.serverTime,
          });
        }
      },
    );
  };

  const handleLeaveRoom = () => {
    socket.emit('room:leave', { roomId });
    onExitToHome();
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleLocalPlay = useCallback(
    (time: number) => {
      socket.emit('video:play', { roomId, currentTime: time }, (res: ActionResponse) => {
        if (!res.ok && res.error) showToast(res.error);
      });
    },
    [socket, roomId, showToast],
  );

  const handleLocalPause = useCallback(
    (time: number) => {
      socket.emit('video:pause', { roomId, currentTime: time }, (res: ActionResponse) => {
        if (!res.ok && res.error) showToast(res.error);
      });
    },
    [socket, roomId, showToast],
  );

  const handleLocalSeek = useCallback(
    (time: number) => {
      socket.emit('video:seek', { roomId, currentTime: time }, (res: ActionResponse) => {
        if (!res.ok && res.error) showToast(res.error);
      });
    },
    [socket, roomId, showToast],
  );

  const handleSyncNow = () => {
    socket.emit(
      'room:sync_request',
      { roomId },
      (res: ActionResponse<VideoSyncState>) => {
        if (res.ok && res.data) {
          setSyncState(res.data);
          window.setTimeout(() => playerRef.current?.resyncToServer(), 50);
        } else if (res.error) {
          showToast(res.error);
        }
      },
    );
  };

  const handleChangeVideo = (urlOrId: string): Promise<{ ok: boolean; error?: string }> => {
    return new Promise((resolve) => {
      socket.emit(
        'video:change',
        { roomId, videoUrlOrId: urlOrId },
        (res: ActionResponse) => {
          resolve({ ok: res.ok, error: res.error });
        },
      );
    });
  };

  const handleSendChat = (text: string) => {
    socket.emit('chat:send', { roomId, text }, (res: ActionResponse) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleSendReaction = (emoji: string) => {
    socket.emit('reaction:send', { roomId, emoji }, (res: ActionResponse) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleAssignRole = (
    targetParticipantId: string,
    role: Exclude<Role, 'host'>,
  ) => {
    socket.emit(
      'role:assign',
      { roomId, targetParticipantId, role },
      (res: ActionResponse) => {
        if (!res.ok && res.error) showToast(res.error);
      },
    );
  };

  const handleTransferHost = (targetParticipantId: string) => {
    socket.emit(
      'role:transfer_host',
      { roomId, targetParticipantId },
      (res: ActionResponse) => {
        if (!res.ok && res.error) showToast(res.error);
      },
    );
  };

  const handleKickParticipant = (targetParticipantId: string) => {
    socket.emit('participant:kick', { roomId, targetParticipantId }, (res: ActionResponse) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleRequestControl = () => {
    socket.emit('request:control', { roomId }, (res: ActionResponse) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleResolveRequest = (requestId: string, approved: boolean) => {
    socket.emit('request:resolve', { roomId, requestId, approved }, (res: ActionResponse) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleUpdateSettings = (settings: Partial<RoomSettings>) => {
    socket.emit('room:update_settings', { roomId, settings }, (res: ActionResponse) => {
      if (!res.ok && res.error) showToast(res.error);
    });
  };

  const handleToggleFullscreen = async () => {
    const el = playerContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  // Waiting room view when join approval is required
  if (pendingInfo && !roomState) {
    return (
      <div className="min-h-screen bg-[#0B0B0C] text-[#FAFAFA] flex items-center justify-center p-4">
        <div className="w-full max-w-[380px] rounded-lg bg-[#111113] border border-[#27272A] p-5 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <h1 className="text-sm font-semibold text-[#FAFAFA]">Waiting for approval</h1>
              <span className="text-[11px] font-mono text-[#71717A] tabular-nums">
                {pendingInfo.roomId}
              </span>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Your join request as <span className="text-[#FAFAFA]">{pendingInfo.username}</span>{' '}
              for <span className="text-[#FAFAFA]">{pendingInfo.title}</span> is pending host review.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="w-full h-9 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // Direct link join prompt
  if (!roomState || !self || !syncState) {
    return (
      <div className="min-h-screen bg-[#0B0B0C] text-[#FAFAFA] flex items-center justify-center p-4">
        <div className="w-full max-w-[380px] rounded-lg bg-[#111113] border border-[#27272A] p-5 space-y-4">
          {loadingSummary ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs font-mono text-[#A1A1AA]">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-[#27272A] border-t-[#FAFAFA] animate-spin" />
              <span>Loading {roomId}...</span>
            </div>
          ) : summaryError ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[#FAFAFA]">Room unavailable</h2>
                <p className="text-xs text-[#A1A1AA]">{summaryError}</p>
              </div>
              <button
                type="button"
                onClick={() => onExitToHome()}
                className="w-full h-9 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] text-xs font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-1 pb-2 border-b border-[#27272A]">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-sm font-semibold text-[#FAFAFA] truncate">
                    {roomSummary?.title ?? `Room ${roomId}`}
                  </h1>
                  <span className="rounded-md bg-[#18181B] border border-[#27272A] px-1.5 py-0.5 text-[11px] font-mono text-[#A1A1AA] tabular-nums shrink-0">
                    {roomId}
                  </span>
                </div>
                <p className="text-xs text-[#71717A] tabular-nums">
                  {roomSummary?.participantCount ?? 0} in room
                  {roomSummary?.requireJoinApproval ? ' · Approval required' : ''}
                </p>
              </div>

              <form onSubmit={handleDirectJoin} className="space-y-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#A1A1AA]">
                    Display name
                  </label>
                  <input
                    type="text"
                    value={joinUsername}
                    maxLength={30}
                    autoFocus
                    onChange={(e) => setJoinUsername(e.target.value)}
                    placeholder="Sam"
                    className="w-full h-10 rounded-md bg-[#18181B] border border-[#27272A] focus:border-[#52525B] focus:outline-none px-3 text-sm text-[#FAFAFA] placeholder:text-[#71717A] transition-colors duration-100"
                  />
                </div>

                {joinError && <p className="text-xs text-[#FF0033]">{joinError}</p>}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onExitToHome()}
                    className="h-10 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] px-3.5 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={joining || status !== 'connected'}
                    className="flex-1 h-10 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] disabled:opacity-40 text-sm font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer"
                  >
                    {joining ? 'Joining...' : 'Join room'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  const pendingCount = roomState.pendingRequests.length;

  return (
    <div className="min-h-screen lg:h-screen bg-[#0B0B0C] text-[#FAFAFA] flex flex-col lg:overflow-hidden">
      {/* Top Bar — 48px fixed height */}
      <header className="h-12 shrink-0 bg-[#0B0B0C] border-b border-[#27272A] px-3 lg:px-4 flex items-center justify-between gap-3">
        {/* Left: App Name + / + Monospace Room Code with Click-to-Copy */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="inline-flex items-center hover:opacity-85 transition-opacity duration-100 cursor-pointer shrink-0"
            title="Return to SyncTube Home"
          >
            <SyncTubeLogo size="sm" />
          </button>
          <span className="text-[#3F3F46] text-xs">/</span>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#111113] hover:bg-[#202024] border border-[#27272A] hover:border-[#3F3F46] px-2 py-1 text-xs font-mono tabular-nums text-[#FAFAFA] transition-colors duration-100 cursor-pointer shrink-0"
            title="Copy room code"
          >
            <span>{roomState.roomId}</span>
            {copiedCode ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#22C55E]">
                <Check className="w-3 h-3" strokeWidth={2} />
                Copied
              </span>
            ) : (
              <Copy className="w-3 h-3 text-[#71717A]" strokeWidth={1.75} />
            )}
          </button>
          <span className="hidden md:inline text-xs text-[#71717A] truncate max-w-[240px] pl-1">
            {roomState.title}
          </span>
        </div>

        {/* Right: Connection Indicator + Role Badge + Share + Leave */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-mono text-[#A1A1AA]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status === 'connected'
                  ? 'bg-[#22C55E]'
                  : status === 'connecting'
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#FF0033]'
              }`}
            />
            <span>{status === 'connected' ? 'Live' : 'Reconnecting'}</span>
          </div>

          <RoleBadge role={self.role} />

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 h-7 rounded-md bg-[#111113] hover:bg-[#202024] border border-[#27272A] hover:border-[#3F3F46] px-2.5 text-xs font-medium text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-[#A1A1AA]" strokeWidth={1.75} />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            type="button"
            onClick={handleLeaveRoom}
            className="inline-flex items-center gap-1.5 h-7 rounded-md bg-transparent hover:bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] px-2.5 text-xs font-medium text-[#A1A1AA] hover:text-[#FF0033] transition-colors duration-100 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Leave</span>
          </button>
        </div>
      </header>

      {/* Slim Bottom-Left Toast */}
      {toastError && (
        <div className="fixed bottom-4 left-4 z-50 max-w-sm rounded-md bg-[#18181B] border border-[#3F3F46] px-3 py-2 text-xs text-[#FAFAFA] flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-[#FF0033] shrink-0" strokeWidth={1.75} />
          <span>{toastError}</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Stage Column */}
        <main className="flex-1 flex flex-col min-w-0 bg-[#0B0B0C] p-3 lg:p-4 gap-3 lg:overflow-y-auto">
          <div className="w-full max-w-[1180px] mx-auto flex flex-col gap-3">
            <YouTubePlayer
              ref={playerRef}
              syncState={syncState}
              canControl={canControl}
              reactions={reactions}
              containerRef={playerContainerRef}
              onLocalPlay={handleLocalPlay}
              onLocalPause={handleLocalPause}
              onLocalSeek={handleLocalSeek}
              onProgress={(cur, dur) => {
                setUiCurrentTime(cur);
                setUiDuration(dur);
              }}
              onMuteChange={setIsMuted}
            />

            <ControlsBar
              playState={syncState.playState}
              currentTime={uiCurrentTime}
              duration={uiDuration}
              role={self.role}
              canControl={canControl}
              hasPendingControlRequest={hasPendingControlRequest}
              isMuted={isMuted}
              isFullscreen={isFullscreen}
              onPlay={() => playerRef.current?.play()}
              onPause={() => playerRef.current?.pause()}
              onSeek={(sec) => playerRef.current?.seekTo(sec)}
              onVolumeChange={(vol) => playerRef.current?.setVolume(vol)}
              onToggleMute={() => playerRef.current?.toggleMute()}
              onToggleFullscreen={handleToggleFullscreen}
              onSyncNow={handleSyncNow}
              onChangeVideo={handleChangeVideo}
              onSendReaction={handleSendReaction}
              onRequestControl={handleRequestControl}
            />
          </div>
        </main>

        {/* Right Sidebar */}
        <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#27272A] bg-[#111113] flex flex-col min-h-[420px] lg:min-h-0">
          {/* Underline Tab Bar (h-10) */}
          <div className="h-10 shrink-0 grid grid-cols-3 border-b border-[#27272A] px-2">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`text-xs font-medium border-b-2 transition-colors duration-100 cursor-pointer ${
                activeTab === 'chat'
                  ? 'border-[#FAFAFA] text-[#FAFAFA]'
                  : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              Chat
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('participants')}
              className={`text-xs font-medium border-b-2 tabular-nums transition-colors duration-100 cursor-pointer ${
                activeTab === 'participants'
                  ? 'border-[#FAFAFA] text-[#FAFAFA]'
                  : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              Users ({roomState.participants.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`inline-flex items-center justify-center gap-1.5 text-xs font-medium border-b-2 transition-colors duration-100 cursor-pointer ${
                activeTab === 'requests'
                  ? 'border-[#FAFAFA] text-[#FAFAFA]'
                  : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              <span>Requests</span>
              {pendingCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[16px] h-4 rounded-md bg-[#FF0033] px-1 text-[10px] font-mono font-medium text-[#FAFAFA] tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            {activeTab === 'chat' && (
              <ChatPanel
                messages={roomState.chatMessages}
                selfId={self.id}
                onSendMessage={handleSendChat}
              />
            )}

            {activeTab === 'participants' && (
              <ParticipantList
                participants={roomState.participants}
                selfId={self.id}
                selfRole={self.role}
                onAssignRole={handleAssignRole}
                onTransferHost={handleTransferHost}
                onKickParticipant={handleKickParticipant}
              />
            )}

            {activeTab === 'requests' && (
              <ApprovalRequestsPanel
                requests={roomState.pendingRequests}
                canApprove={canApprove}
                onResolveRequest={handleResolveRequest}
              />
            )}
          </div>
        </aside>
      </div>

      <ShareModal
        isOpen={shareOpen}
        roomId={roomState.roomId}
        roomTitle={roomState.title}
        isHost={self.role === 'host'}
        settings={roomState.settings}
        onClose={() => setShareOpen(false)}
        onUpdateSettings={handleUpdateSettings}
      />
    </div>
  );
};
