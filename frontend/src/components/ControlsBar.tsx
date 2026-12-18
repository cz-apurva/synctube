import React, { useState } from 'react';
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PlayState, Role } from '../types';
import { formatTime } from '../utils/youtube';

const QUICK_REACTIONS = ['🔥', '😂', '❤️', '👏', '😮', '🎉'];

interface ControlsBarProps {
  playState: PlayState;
  currentTime: number;
  duration: number;
  role: Role;
  canControl: boolean;
  hasPendingControlRequest: boolean;
  isMuted: boolean;
  isFullscreen: boolean;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onSyncNow: () => void;
  onChangeVideo: (urlOrId: string) => Promise<{ ok: boolean; error?: string }>;
  onSendReaction: (emoji: string) => void;
  onRequestControl: () => void;
}

export const ControlsBar: React.FC<ControlsBarProps> = ({
  playState,
  currentTime,
  duration,
  canControl,
  hasPendingControlRequest,
  isMuted,
  isFullscreen,
  onPlay,
  onPause,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleFullscreen,
  onSyncNow,
  onChangeVideo,
  onSendReaction,
  onRequestControl,
}) => {
  const [volume, setVolume] = useState(100);
  const [videoInput, setVideoInput] = useState('');
  const [videoError, setVideoError] = useState<string | null>(null);
  const [changingVideo, setChangingVideo] = useState(false);

  const safeDuration = duration > 0 ? duration : Math.max(currentTime, 1);
  const clampedCurrent = Math.min(currentTime, safeDuration);
  const progressPercent = Math.min(100, Math.max(0, (clampedCurrent / safeDuration) * 100));

  const handleVolumeSlider = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    onVolumeChange(val);
  };

  const handleSeekInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canControl) return;
    onSeek(Number(e.target.value));
  };

  const handleVideoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canControl || !videoInput.trim()) return;
    setVideoError(null);
    setChangingVideo(true);
    const res = await onChangeVideo(videoInput.trim());
    setChangingVideo(false);
    if (res.ok) {
      setVideoInput('');
    } else {
      setVideoError(res.error ?? 'Could not load video.');
    }
  };

  return (
    <div className="rounded-lg bg-[#111113] border border-[#27272A] p-2.5 flex flex-col gap-2.5">
      {/* Top Row: Video URL Load Form (Controllers) OR Read-only Notice (Viewers) */}
      {canControl ? (
        <form onSubmit={handleVideoSubmit} className="space-y-1">
          <div className="flex gap-2">
            <input
              type="text"
              value={videoInput}
              onChange={(e) => {
                setVideoInput(e.target.value);
                if (videoError) setVideoError(null);
              }}
              placeholder="Paste YouTube URL or video ID..."
              className="flex-1 h-8 rounded-md bg-[#18181B] border border-[#27272A] focus:border-[#3F3F46] focus:outline-none px-2.5 text-xs font-mono text-[#FAFAFA] placeholder:text-[#71717A] transition-colors duration-100"
            />
            <button
              type="submit"
              disabled={changingVideo || !videoInput.trim()}
              className="h-8 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] disabled:opacity-40 px-3 text-xs font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              {changingVideo ? 'Loading...' : 'Load'}
            </button>
          </div>
          {videoError && <p className="text-[11px] text-[#FF0033]">{videoError}</p>}
        </form>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-md bg-[#18181B] border border-[#27272A] px-2.5 py-1.5">
          <span className="text-xs text-[#A1A1AA] truncate">
            Read-only mode · Controls require Host or Mod approval
          </span>
          <button
            type="button"
            disabled={hasPendingControlRequest}
            onClick={onRequestControl}
            className="h-7 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] disabled:bg-[#27272A] disabled:text-[#71717A] px-2.5 text-[11px] font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            {hasPendingControlRequest ? 'Requested' : 'Request Change'}
          </button>
        </div>
      )}

      {/* Seek Bar: 4px solid track (#27272A), solid #FF0033 fill, crisp thumb on hover */}
      <div className="relative h-3 flex items-center group">
        <div className="w-full h-1 bg-[#27272A] rounded-full overflow-hidden">
          <div className="h-full bg-[#FF0033]" style={{ width: `${progressPercent}%` }} />
        </div>
        {canControl && (
          <div
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full bg-[#FAFAFA] opacity-0 group-hover:opacity-100 transition-opacity duration-100"
            style={{ left: `${progressPercent}%` }}
          />
        )}
        <input
          type="range"
          min={0}
          max={safeDuration}
          step={0.5}
          value={clampedCurrent}
          disabled={!canControl}
          onChange={handleSeekInput}
          aria-label="Video seek bar"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />
      </div>

      {/* Bottom Row: Left = Play/Pause, 00:00 / 00:00, Mute; Right = Flat Reactions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {canControl && (
            <>
              <button
                type="button"
                onClick={playState === 'playing' ? onPause : onPlay}
                className="inline-flex items-center justify-center h-8 w-8 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] text-[#0B0B0C] transition-colors duration-100 cursor-pointer"
                title={playState === 'playing' ? 'Pause (Space)' : 'Play (Space)'}
                aria-label={playState === 'playing' ? 'Pause' : 'Play'}
              >
                {playState === 'playing' ? (
                  <Pause className="w-4 h-4 fill-current" strokeWidth={1.75} />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.75} />
                )}
              </button>

              <button
                type="button"
                onClick={() => onSeek(Math.max(0, currentTime - 10))}
                className="inline-flex items-center gap-1 h-8 px-2 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] text-[11px] font-mono tabular-nums text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
                title="Rewind 10s"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>10</span>
              </button>

              <button
                type="button"
                onClick={() => onSeek(currentTime + 10)}
                className="inline-flex items-center gap-1 h-8 px-2 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] text-[11px] font-mono tabular-nums text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
                title="Forward 10s"
              >
                <span>10</span>
                <RotateCw className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </>
          )}

          {/* Tabular-nums timestamp */}
          <span className="px-1.5 text-xs font-mono tabular-nums text-[#A1A1AA] select-none">
            <span className="text-[#FAFAFA]">{formatTime(currentTime)}</span>
            <span className="text-[#71717A] mx-1">/</span>
            <span>{formatTime(duration)}</span>
          </span>

          {/* Mute + Volume */}
          <div className="flex items-center gap-1 pl-1.5 border-l border-[#27272A]">
            <button
              type="button"
              onClick={onToggleMute}
              className="h-8 w-8 inline-flex items-center justify-center rounded-md text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#202024] transition-colors duration-100 cursor-pointer"
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-[#FF0033]" strokeWidth={1.75} />
              ) : (
                <Volume2 className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeSlider}
              aria-label="Volume"
              className="hidden sm:block w-16 h-1 rounded-full bg-[#27272A] accent-[#F4F4F5] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onSyncNow}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
            title="Re-sync timestamp"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Sync</span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center justify-center h-8 w-8 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors duration-100 cursor-pointer"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <Maximize className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
          </button>
        </div>

        {/* Compact Flat Reaction Buttons */}
        <div className="flex items-center gap-1">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onSendReaction(emoji)}
              className="h-8 w-8 rounded-md bg-[#18181B] hover:bg-[#202024] border border-[#27272A] hover:border-[#3F3F46] transition-colors duration-100 flex items-center justify-center text-sm cursor-pointer"
              title={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
