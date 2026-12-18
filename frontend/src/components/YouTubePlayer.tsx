import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { AlertCircle, Lock, Play, VolumeX } from 'lucide-react';
import { PlayState, Reaction, VideoSyncState } from '../types';
import { ReactionsOverlay } from './ReactionsOverlay';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: -1;
        ENDED: 0;
        PLAYING: 1;
        PAUSED: 2;
        BUFFERING: 3;
        CUED: 5;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  destroy: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
}

let ytApiPromise: Promise<NonNullable<Window['YT']>> | null = null;

function loadYouTubeIframeApi(): Promise<NonNullable<Window['YT']>> {
  if (typeof window !== 'undefined' && window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to initialize.'));
      }
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API script.'));
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  resyncToServer: () => void;
}

interface YouTubePlayerProps {
  syncState: VideoSyncState;
  canControl: boolean;
  reactions: Reaction[];
  containerRef: React.RefObject<HTMLDivElement>;
  onLocalPlay: (currentTime: number) => void;
  onLocalPause: (currentTime: number) => void;
  onLocalSeek: (currentTime: number) => void;
  onProgress: (currentTime: number, duration: number) => void;
  onMuteChange: (muted: boolean) => void;
}

interface AuthoritativeAnchor {
  videoId: string;
  playState: PlayState;
  baseTime: number;
  receivedAtMs: number;
}

export const YouTubePlayer = forwardRef<YouTubePlayerHandle, YouTubePlayerProps>(
  function YouTubePlayer(
    {
      syncState,
      canControl,
      reactions,
      containerRef,
      onLocalPlay,
      onLocalPause,
      onLocalSeek,
      onProgress,
      onMuteChange,
    },
    ref,
  ) {
    const mountElRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const isReadyRef = useRef(false);
    const canControlRef = useRef(canControl);
    const isRemoteSyncRef = useRef(false);
    const ignoreLocalUntilRef = useRef(0);
    const remoteSyncTimerRef = useRef<number | null>(null);
    const loadedVideoIdRef = useRef<string>(syncState.videoId);

    const anchorRef = useRef<AuthoritativeAnchor>({
      videoId: syncState.videoId,
      playState: syncState.playState,
      baseTime: syncState.currentTime,
      receivedAtMs: Date.now(),
    });

    const callbacksRef = useRef({
      onLocalPlay,
      onLocalPause,
      onLocalSeek,
      onProgress,
      onMuteChange,
    });

    useEffect(() => {
      canControlRef.current = canControl;
    }, [canControl]);

    useEffect(() => {
      callbacksRef.current = {
        onLocalPlay,
        onLocalPause,
        onLocalSeek,
        onProgress,
        onMuteChange,
      };
    }, [onLocalPlay, onLocalPause, onLocalSeek, onProgress, onMuteChange]);

    const [playerError, setPlayerError] = useState<string | null>(null);
    const [isApiReady, setIsApiReady] = useState(false);
    const [autoplayBlocked, setAutoplayBlocked] = useState(false);

    const getExpectedTime = useCallback((anchor: AuthoritativeAnchor): number => {
      if (anchor.playState === 'playing') {
        return anchor.baseTime + Math.max(0, (Date.now() - anchor.receivedAtMs) / 1000);
      }
      return anchor.baseTime;
    }, []);

    const beginRemoteGuard = useCallback((durationMs = 950) => {
      isRemoteSyncRef.current = true;
      ignoreLocalUntilRef.current = Date.now() + durationMs;
      if (remoteSyncTimerRef.current !== null) {
        window.clearTimeout(remoteSyncTimerRef.current);
      }
      remoteSyncTimerRef.current = window.setTimeout(() => {
        isRemoteSyncRef.current = false;
        remoteSyncTimerRef.current = null;
      }, durationMs);
    }, []);

    const applyAnchorToPlayer = useCallback(
      (anchor: AuthoritativeAnchor, forceSeek = false) => {
        const player = playerRef.current;
        if (!player || !isReadyRef.current || !window.YT) {
          return;
        }

        const targetTime = getExpectedTime(anchor);
        const YTState = window.YT.PlayerState;
        const currentPlayerState = player.getPlayerState();
        const currentPlayerTime = player.getCurrentTime() || 0;

        beginRemoteGuard(950);

        if (loadedVideoIdRef.current !== anchor.videoId) {
          loadedVideoIdRef.current = anchor.videoId;
          setPlayerError(null);
          if (anchor.playState === 'playing') {
            player.loadVideoById({ videoId: anchor.videoId, startSeconds: targetTime });
          } else {
            player.cueVideoById({ videoId: anchor.videoId, startSeconds: targetTime });
          }
          return;
        }

        const driftThreshold = anchor.playState === 'playing' ? 1.35 : 0.35;
        if (forceSeek || Math.abs(currentPlayerTime - targetTime) > driftThreshold) {
          player.seekTo(targetTime, true);
        }

        if (anchor.playState === 'playing') {
          if (currentPlayerState !== YTState.PLAYING && currentPlayerState !== YTState.BUFFERING) {
            player.playVideo();
            window.setTimeout(() => {
              const p = playerRef.current;
              if (!p || !isReadyRef.current || !window.YT) return;
              const st = p.getPlayerState();
              if (
                anchorRef.current.playState === 'playing' &&
                st !== window.YT.PlayerState.PLAYING &&
                st !== window.YT.PlayerState.BUFFERING
              ) {
                setAutoplayBlocked(true);
              } else {
                setAutoplayBlocked(false);
              }
            }, 600);
          } else {
            setAutoplayBlocked(false);
          }
        } else {
          setAutoplayBlocked(false);
          if (currentPlayerState === YTState.PLAYING || currentPlayerState === YTState.BUFFERING) {
            player.pauseVideo();
          }
        }
      },
      [beginRemoteGuard, getExpectedTime],
    );

    // Update authoritative anchor whenever server syncState changes
    useEffect(() => {
      const nextAnchor: AuthoritativeAnchor = {
        videoId: syncState.videoId,
        playState: syncState.playState,
        baseTime: syncState.currentTime,
        receivedAtMs: Date.now(),
      };
      anchorRef.current = nextAnchor;
      applyAnchorToPlayer(nextAnchor, false);
    }, [syncState, applyAnchorToPlayer]);

    // Initialize YouTube IFrame Player once
    useEffect(() => {
      let disposed = false;

      loadYouTubeIframeApi()
        .then((YT) => {
          if (disposed || !mountElRef.current) {
            return;
          }

          const initialAnchor = anchorRef.current;
          loadedVideoIdRef.current = initialAnchor.videoId;

          const player = new YT.Player(mountElRef.current, {
            videoId: initialAnchor.videoId,
            playerVars: {
              autoplay: 0,
              controls: 1,
              rel: 0,
              modestbranding: 1,
              playsinline: 1,
              enablejsapi: 1,
            },
            events: {
              onReady: () => {
                if (disposed) return;
                isReadyRef.current = true;
                setIsApiReady(true);
                callbacksRef.current.onMuteChange(player.isMuted());
                applyAnchorToPlayer(anchorRef.current, true);
              },
              onStateChange: (event) => {
                if (disposed) return;

                if (event.data === YT.PlayerState.PLAYING) {
                  setAutoplayBlocked(false);
                }

                // Viewers cannot mutate room playback; snap them back to authoritative state
                if (!canControlRef.current) {
                  if (
                    event.data === YT.PlayerState.PLAYING ||
                    event.data === YT.PlayerState.PAUSED
                  ) {
                    applyAnchorToPlayer(anchorRef.current, false);
                  }
                  return;
                }

                // Guard against echo loops caused by remote sync actions
                if (isRemoteSyncRef.current || Date.now() < ignoreLocalUntilRef.current) {
                  return;
                }

                const time = player.getCurrentTime() || 0;
                if (event.data === YT.PlayerState.PLAYING) {
                  anchorRef.current = {
                    ...anchorRef.current,
                    playState: 'playing',
                    baseTime: time,
                    receivedAtMs: Date.now(),
                  };
                  callbacksRef.current.onLocalPlay(time);
                } else if (event.data === YT.PlayerState.PAUSED) {
                  anchorRef.current = {
                    ...anchorRef.current,
                    playState: 'paused',
                    baseTime: time,
                    receivedAtMs: Date.now(),
                  };
                  callbacksRef.current.onLocalPause(time);
                }
              },
              onError: (event) => {
                if (disposed) return;
                setPlayerError(
                  `YouTube player error (${event.data}). Video may be private or embedding-restricted.`,
                );
              },
            },
          });

          playerRef.current = player;
        })
        .catch((err) => {
          if (!disposed) {
            setPlayerError(err instanceof Error ? err.message : 'Failed to load YouTube player.');
          }
        });

      return () => {
        disposed = true;
        isReadyRef.current = false;
        if (remoteSyncTimerRef.current !== null) {
          window.clearTimeout(remoteSyncTimerRef.current);
        }
        try {
          playerRef.current?.destroy();
        } catch {
          // Ignore destroy errors during teardown
        }
        playerRef.current = null;
      };
    }, [applyAnchorToPlayer]);

    // Progress polling & passive drift correction while playing
    useEffect(() => {
      let lastDriftCheckMs = Date.now();
      const interval = window.setInterval(() => {
        const player = playerRef.current;
        if (!player || !isReadyRef.current || !window.YT) {
          return;
        }
        const current = player.getCurrentTime() || 0;
        const duration = player.getDuration() || 0;
        callbacksRef.current.onProgress(current, duration);

        const now = Date.now();
        if (
          now - lastDriftCheckMs >= 3000 &&
          anchorRef.current.playState === 'playing' &&
          !isRemoteSyncRef.current &&
          now > ignoreLocalUntilRef.current
        ) {
          lastDriftCheckMs = now;
          const expected = getExpectedTime(anchorRef.current);
          const drift = Math.abs(current - expected);
          if (drift > 1.8 && player.getPlayerState() === window.YT.PlayerState.PLAYING) {
            beginRemoteGuard(800);
            player.seekTo(expected, true);
          }
        }
      }, 250);

      return () => window.clearInterval(interval);
    }, [beginRemoteGuard, getExpectedTime]);

    useImperativeHandle(
      ref,
      () => ({
        play: () => {
          if (!canControlRef.current || !playerRef.current || !isReadyRef.current) return;
          const time = playerRef.current.getCurrentTime() || 0;
          beginRemoteGuard(600);
          playerRef.current.playVideo();
          anchorRef.current = {
            ...anchorRef.current,
            playState: 'playing',
            baseTime: time,
            receivedAtMs: Date.now(),
          };
          callbacksRef.current.onLocalPlay(time);
        },
        pause: () => {
          if (!canControlRef.current || !playerRef.current || !isReadyRef.current) return;
          const time = playerRef.current.getCurrentTime() || 0;
          beginRemoteGuard(600);
          playerRef.current.pauseVideo();
          anchorRef.current = {
            ...anchorRef.current,
            playState: 'paused',
            baseTime: time,
            receivedAtMs: Date.now(),
          };
          callbacksRef.current.onLocalPause(time);
        },
        seekTo: (seconds: number) => {
          if (!canControlRef.current || !playerRef.current || !isReadyRef.current) return;
          const clamped = Math.max(0, seconds);
          beginRemoteGuard(700);
          playerRef.current.seekTo(clamped, true);
          anchorRef.current = {
            ...anchorRef.current,
            baseTime: clamped,
            receivedAtMs: Date.now(),
          };
          callbacksRef.current.onLocalSeek(clamped);
        },
        setVolume: (volume: number) => {
          const player = playerRef.current;
          if (!player || !isReadyRef.current) return;
          const clamped = Math.max(0, Math.min(100, volume));
          player.setVolume(clamped);
          if (clamped > 0 && player.isMuted()) {
            player.unMute();
            callbacksRef.current.onMuteChange(false);
          } else if (clamped === 0 && !player.isMuted()) {
            player.mute();
            callbacksRef.current.onMuteChange(true);
          }
        },
        toggleMute: () => {
          const player = playerRef.current;
          if (!player || !isReadyRef.current) return;
          if (player.isMuted()) {
            player.unMute();
            callbacksRef.current.onMuteChange(false);
          } else {
            player.mute();
            callbacksRef.current.onMuteChange(true);
          }
        },
        resyncToServer: () => {
          applyAnchorToPlayer(anchorRef.current, true);
        },
      }),
      [applyAnchorToPlayer, beginRemoteGuard],
    );

    const handleUnblockAutoplay = () => {
      const player = playerRef.current;
      if (!player || !isReadyRef.current) return;
      player.mute();
      callbacksRef.current.onMuteChange(true);
      applyAnchorToPlayer(anchorRef.current, true);
      setAutoplayBlocked(false);
    };

    return (
      <div
        ref={containerRef}
        className="relative w-full aspect-video bg-black border border-[#27272A] rounded-lg overflow-hidden"
      >
        <div ref={mountElRef} className="w-full h-full" />

        {!isApiReady && !playerError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0B0B0C] text-[#A1A1AA] gap-2 z-10">
            <span className="h-4 w-4 rounded-full border-2 border-[#27272A] border-t-[#FAFAFA] animate-spin" />
            <span className="text-xs font-mono">Loading player...</span>
          </div>
        )}

        {playerError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0B0C] px-6 text-center z-30 gap-1.5">
            <AlertCircle className="w-5 h-5 text-[#FF0033]" strokeWidth={1.75} />
            <p className="text-xs font-medium text-[#FAFAFA]">Video unavailable</p>
            <p className="text-xs text-[#A1A1AA] max-w-md">{playerError}</p>
          </div>
        )}

        {!canControl && (
          <div className="absolute inset-0 z-10 cursor-default" title="Read-only mode">
            <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#111113] border border-[#27272A] px-2 py-1 text-[11px] font-mono text-[#A1A1AA]">
              <Lock className="w-3 h-3 text-[#71717A]" strokeWidth={1.75} />
              <span>Read-only</span>
            </div>
          </div>
        )}

        {autoplayBlocked && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0B0B0C]/85">
            <button
              type="button"
              onClick={handleUnblockAutoplay}
              className="inline-flex items-center gap-2 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] px-3.5 py-2 text-xs font-medium text-[#0B0B0C] transition-colors duration-100 cursor-pointer"
            >
              <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} />
              <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.75} />
              <span>Sync &amp; unmute playback</span>
            </button>
          </div>
        )}

        <ReactionsOverlay reactions={reactions} />
      </div>
    );
  },
);
