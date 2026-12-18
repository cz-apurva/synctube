import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SyncTubeLogo } from '../components/SyncTubeLogo';
import { useSocket } from '../hooks/useSocket';
import { ActionResponse, Participant, RoomState } from '../types';
import {
  extractRoomCode,
  extractYouTubeVideoId,
  getRecentRooms,
  RecentRoom,
} from '../utils/youtube';

interface HomePageProps {
  onEnteredRoom: (room: RoomState, self: Participant) => void;
  onWaitingApproval: (info: {
    roomId: string;
    title: string;
    username: string;
    participantId: string;
  }) => void;
  bannerMessage?: string | null;
}

const SAMPLE_VIDEOS = [
  { label: 'Big Buck Bunny', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' },
  { label: 'Synthwave Radio', url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY' },
];

export const HomePage: React.FC<HomePageProps> = ({
  onEnteredRoom,
  onWaitingApproval,
  bannerMessage,
}) => {
  const { socket, status } = useSocket();
  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');
  const [recentRooms] = useState<RecentRoom[]>(() => getRecentRooms());

  // Create form state
  const [hostName, setHostName] = useState('');
  const [roomTitle, setRoomTitle] = useState('');
  const [videoInput, setVideoInput] = useState('');
  const [requireJoinApproval, setRequireJoinApproval] = useState(false);
  const [defaultJoinRole, setDefaultJoinRole] = useState<'viewer' | 'participant'>('viewer');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Join form state
  const [joinName, setJoinName] = useState('');
  const [roomInput, setRoomInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const lastRoom = recentRooms[0] ?? null;

  const handleRoomInputChange = (raw: string) => {
    if (raw.includes('/room/')) {
      setRoomInput(extractRoomCode(raw));
    } else {
      setRoomInput(raw.toUpperCase());
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const trimmedName = hostName.trim();
    if (!trimmedName) {
      setCreateError('Display name is required.');
      return;
    }

    const parsedVideoId = extractYouTubeVideoId(videoInput);
    if (!parsedVideoId) {
      setCreateError('Enter a valid YouTube URL or 11-character video ID.');
      return;
    }

    setCreating(true);
    socket.emit(
      'room:create',
      {
        username: trimmedName,
        videoUrlOrId: parsedVideoId,
        title: roomTitle.trim() || undefined,
        requireJoinApproval,
        defaultJoinRole,
      },
      (res: ActionResponse<{ room: RoomState; self: Participant }>) => {
        setCreating(false);
        if (!res.ok || !res.data) {
          setCreateError(res.error ?? 'Failed to create room.');
          return;
        }
        onEnteredRoom(res.data.room, res.data.self);
      },
    );
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);

    const trimmedName = joinName.trim();
    if (!trimmedName) {
      setJoinError('Display name is required.');
      return;
    }

    const code = extractRoomCode(roomInput);
    if (!code) {
      setJoinError('Enter a room code or invite link.');
      return;
    }

    setJoining(true);
    socket.emit(
      'room:join',
      {
        roomId: code,
        username: trimmedName,
      },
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
          onWaitingApproval({
            roomId: res.data.roomId,
            title: res.data.title,
            username: trimmedName,
            participantId: res.data.participantId,
          });
        } else {
          onEnteredRoom(res.data.room, res.data.self);
        }
      },
    );
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FAFAFA] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Column: Contextual Identity Panel */}
      <aside className="lg:col-span-5 bg-[#111113] border-b lg:border-b-0 lg:border-r border-[#27272A] p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-10">
        {/* Top: Brand Wordmark & Socket Status */}
        <div className="flex items-center justify-between gap-4">
          <SyncTubeLogo size="lg" />
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#18181B] border border-[#27272A] px-2 py-1 text-[11px] font-mono text-[#A1A1AA]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                status === 'connected'
                  ? 'bg-[#22C55E]'
                  : status === 'connecting'
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#FF0033]'
              }`}
            />
            <span>{status === 'connected' ? 'WS Live' : status}</span>
          </span>
        </div>

        {/* Middle: Static CSS-only Dual-Track Sync Timeline Diagram */}
        <div className="rounded-lg bg-[#0B0B0C] border border-[#27272A] p-4 space-y-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-[#71717A] border-b border-[#27272A] pb-2 tabular-nums">
            <span>SYNC TIMELINE</span>
            <span>DRIFT &lt; 0.05s</span>
          </div>

          <div className="relative py-1 space-y-3">
            {/* Shared Vertical Sync Cursor Line */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-[62%] w-px bg-[#22C55E] z-10"
              aria-hidden="true"
            >
              <span className="absolute -top-1 -left-[3px] h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
            </div>

            {/* Host Stream Track */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-[#FAFAFA]">Host · 04:12</span>
                <span className="text-[#71717A]">07:45</span>
              </div>
              <div className="h-2.5 w-full rounded-sm bg-[#18181B] border border-[#27272A] overflow-hidden">
                <div className="h-full w-[62%] bg-[#3F3F46]" />
              </div>
            </div>

            {/* Viewer Stream Track */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-[#A1A1AA]">Viewer · 04:12</span>
                <span className="text-[#22C55E]">LOCKED</span>
              </div>
              <div className="h-2.5 w-full rounded-sm bg-[#18181B] border border-[#27272A] overflow-hidden">
                <div className="h-full w-[62%] bg-[#27272A]" />
              </div>
            </div>
          </div>
        </div>

        {/* Bottom: Terse Monospace Technical Notes */}
        <ul className="space-y-2 text-xs font-mono text-[#71717A]">
          <li className="flex items-center gap-2">
            <span className="text-[#3F3F46]">—</span>
            <span>WebSocket frame-level playback sync</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="text-[#3F3F46]">—</span>
            <span>Role-locked Host / Mod / Viewer controls</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="text-[#3F3F46]">—</span>
            <span>Approval queue for participant changes</span>
          </li>
        </ul>
      </aside>

      {/* Right Column: Entry / Login Form */}
      <main className="lg:col-span-7 bg-[#0B0B0C] p-6 sm:p-10 flex items-center justify-center">
        <div className="max-w-[380px] w-full mx-auto space-y-5">
          <div className="space-y-1">
            <h1 className="text-[18px] font-semibold tracking-tight text-[#FAFAFA]">
              Enter a room
            </h1>
            <p className="text-xs text-[#A1A1AA]">
              Join with a code or start a new synced session.
            </p>
          </div>

          {bannerMessage && (
            <div className="rounded-md bg-[#18181B] border border-[#3F3F46] px-3 py-2 text-xs text-[#FAFAFA]">
              {bannerMessage}
            </div>
          )}

          {/* Flat Underline Tab Switch */}
          <div className="grid grid-cols-2 border-b border-[#27272A]">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`pb-2.5 text-xs font-medium border-b-2 transition-colors duration-100 cursor-pointer ${
                activeTab === 'create'
                  ? 'border-[#FAFAFA] text-[#FAFAFA]'
                  : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              Create Room
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('join')}
              className={`pb-2.5 text-xs font-medium border-b-2 transition-colors duration-100 cursor-pointer ${
                activeTab === 'join'
                  ? 'border-[#FAFAFA] text-[#FAFAFA]'
                  : 'border-transparent text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              Join Room
            </button>
          </div>

          {activeTab === 'create' ? (
            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  Display Name
                </label>
                <input
                  type="text"
                  value={hostName}
                  maxLength={30}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="Alex"
                  className="w-full h-10 rounded-md bg-[#111113] border border-[#27272A] focus:border-[#52525B] focus:outline-none px-3 text-sm text-[#FAFAFA] placeholder:text-[#71717A] transition-colors duration-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  Room Title <span className="text-[#71717A]">(optional)</span>
                </label>
                <input
                  type="text"
                  value={roomTitle}
                  maxLength={80}
                  onChange={(e) => setRoomTitle(e.target.value)}
                  placeholder="Friday Session"
                  className="w-full h-10 rounded-md bg-[#111113] border border-[#27272A] focus:border-[#52525B] focus:outline-none px-3 text-sm text-[#FAFAFA] placeholder:text-[#71717A] transition-colors duration-100"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  YouTube URL or Video ID
                </label>
                <input
                  type="text"
                  value={videoInput}
                  onChange={(e) => setVideoInput(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full h-10 rounded-md bg-[#111113] border border-[#27272A] focus:border-[#52525B] focus:outline-none px-3 text-xs font-mono text-[#FAFAFA] placeholder:font-sans placeholder:text-[#71717A] transition-colors duration-100"
                />
                <div className="flex items-center gap-2 pt-0.5">
                  <span className="text-[11px] text-[#71717A]">Samples:</span>
                  {SAMPLE_VIDEOS.map((sample) => (
                    <button
                      key={sample.url}
                      type="button"
                      onClick={() => setVideoInput(sample.url)}
                      className="text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] underline underline-offset-2 transition-colors duration-100 cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <label className="h-9 flex items-center justify-between rounded-md bg-[#111113] border border-[#27272A] px-2.5 cursor-pointer">
                  <span className="text-xs text-[#A1A1AA]">Join approval</span>
                  <input
                    type="checkbox"
                    checked={requireJoinApproval}
                    onChange={(e) => setRequireJoinApproval(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#FAFAFA] cursor-pointer"
                  />
                </label>

                <div className="h-9 flex items-center justify-between rounded-md bg-[#111113] border border-[#27272A] px-2.5">
                  <span className="text-xs text-[#A1A1AA]">Join as</span>
                  <select
                    value={defaultJoinRole}
                    onChange={(e) =>
                      setDefaultJoinRole(e.target.value as 'viewer' | 'participant')
                    }
                    className="bg-transparent text-xs text-[#FAFAFA] focus:outline-none cursor-pointer"
                  >
                    <option value="viewer" className="bg-[#111113]">
                      Viewer
                    </option>
                    <option value="participant" className="bg-[#111113]">
                      Participant
                    </option>
                  </select>
                </div>
              </div>

              {createError && <p className="text-xs text-[#FF0033]">{createError}</p>}

              <button
                type="submit"
                disabled={creating || status !== 'connected'}
                className="w-full h-10 rounded-md bg-[#FAFAFA] hover:bg-[#E4E4E7] disabled:opacity-40 text-sm font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer disabled:cursor-not-allowed"
              >
                {creating ? 'Creating...' : 'Create Room'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoinSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  Display Name
                </label>
                <input
                  type="text"
                  value={joinName}
                  maxLength={30}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="Jordan"
                  className="w-full h-10 rounded-md bg-[#111113] border border-[#27272A] focus:border-[#52525B] focus:outline-none px-3 text-sm text-[#FAFAFA] placeholder:text-[#71717A] transition-colors duration-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  Room Code or Invite Link
                </label>
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => handleRoomInputChange(e.target.value)}
                  placeholder="X7K2P9QR"
                  className="w-full h-10 rounded-md bg-[#111113] border border-[#27272A] focus:border-[#52525B] focus:outline-none px-3 text-sm font-mono uppercase text-[#FAFAFA] placeholder:text-[#71717A] transition-colors duration-100"
                />
              </div>

              {joinError && <p className="text-xs text-[#FF0033]">{joinError}</p>}

              <button
                type="submit"
                disabled={joining || status !== 'connected'}
                className="w-full h-10 rounded-md bg-[#FAFAFA] hover:bg-[#E4E4E7] disabled:opacity-40 text-sm font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer disabled:cursor-not-allowed"
              >
                {joining ? 'Joining...' : 'Join Room'}
              </button>
            </form>
          )}

          {/* Recent Room Shortcut */}
          {lastRoom && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('join');
                setRoomInput(lastRoom.roomId);
              }}
              className="w-full flex items-center justify-between rounded-md bg-[#111113] hover:bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] px-3 py-2 text-xs text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
            >
              <span className="font-mono tabular-nums">
                Rejoin last room · <span className="text-[#FAFAFA]">{lastRoom.roomId}</span>
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#71717A]" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </main>
    </div>
  );
};
