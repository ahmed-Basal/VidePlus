import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useVideoPlayer, VideoPlayer } from 'expo-video';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setPlaying, setProgress } from '@/store/slices/playerSlice';

interface PlayerContextValue {
  videoPlayer: VideoPlayer;
  seekBy: (deltaSeconds: number) => void;
  seekTo: (seconds: number) => void;
  togglePlayPause: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const streamUrl = useAppSelector((s) => s.player.streamUrl);
  const isYouTube = useAppSelector((s) => s.player.isYouTube);
  const mode = useAppSelector((s) => s.player.mode);
  const isPlaying = useAppSelector((s) => s.player.isPlaying);
  const playbackRate = useAppSelector((s) => s.player.playbackRate);
  const isMuted = useAppSelector((s) => s.player.isMuted);
  const activeVideoId = useAppSelector((s) => s.player.activeVideo?.id ?? null);
  const currentTime = useAppSelector((s) => s.player.currentTime);

  const lastSourceRef = useRef<string | null>(null);
  const appliedResumeForIdRef = useRef<number | null>(null);
  const pendingResumeRef = useRef<{ videoId: number; seconds: number } | null>(null);
  const latestCurrentTimeRef = useRef(0);
  latestCurrentTimeRef.current = currentTime;

  const source = !isYouTube && mode !== 'hidden' && streamUrl ? streamUrl : null;

  // Initialize with null so replace() loads the source exactly once
  const videoPlayer = useVideoPlayer(null, (player) => {
    player.timeUpdateEventInterval = 1;
    player.loop = false;
  });

  useEffect(() => {
    if (!source) {
      lastSourceRef.current = null;
      pendingResumeRef.current = null;
      try {
        videoPlayer.pause();
      } catch {
        // Ignore if released
      }
      return;
    }

    if (lastSourceRef.current !== source) {
      lastSourceRef.current = source;
      if (
        activeVideoId &&
        appliedResumeForIdRef.current !== activeVideoId &&
        latestCurrentTimeRef.current > 2
      ) {
        pendingResumeRef.current = {
          videoId: activeVideoId,
          seconds: latestCurrentTimeRef.current,
        };
      } else {
        pendingResumeRef.current = null;
      }

      try {
        videoPlayer.replace(source);
        if (isPlaying) {
          videoPlayer.play();
        }
      } catch {
        // Ignore
      }
    }
  }, [source, activeVideoId, isPlaying, videoPlayer]);

  useEffect(() => {
    if (!source) return;
    try {
      if (isPlaying) {
        videoPlayer.play();
      } else {
        videoPlayer.pause();
      }
    } catch {
      // Ignore
    }
  }, [isPlaying, source, videoPlayer]);

  useEffect(() => {
    try {
      videoPlayer.playbackRate = playbackRate;
    } catch {
      // Ignore
    }
  }, [playbackRate, videoPlayer]);

  useEffect(() => {
    try {
      videoPlayer.muted = isMuted;
    } catch {
      // Ignore
    }
  }, [isMuted, videoPlayer]);

  useEffect(() => {
    const statusSub = videoPlayer.addListener('statusChange', (payload) => {
      if (
        payload.status === 'readyToPlay' &&
        pendingResumeRef.current &&
        pendingResumeRef.current.videoId === activeVideoId
      ) {
        const targetSeconds = pendingResumeRef.current.seconds;
        appliedResumeForIdRef.current = pendingResumeRef.current.videoId;
        pendingResumeRef.current = null;
        try {
          videoPlayer.currentTime = targetSeconds;
        } catch {
          // Ignore
        }
      }
    });
    const playingSub = videoPlayer.addListener('playingChange', (payload) => {
      dispatch(setPlaying(payload.isPlaying));
    });
    const timeSub = videoPlayer.addListener('timeUpdate', (payload) => {
      dispatch(
        setProgress({
          currentTime: payload.currentTime,
          duration: videoPlayer.duration || undefined,
        })
      );
    });
    return () => {
      statusSub.remove();
      playingSub.remove();
      timeSub.remove();
    };
  }, [videoPlayer, dispatch, activeVideoId]);

  const seekBy = (deltaSeconds: number) => {
    try {
      const next = Math.max(
        0,
        Math.min(
          videoPlayer.duration || Number.MAX_SAFE_INTEGER,
          (videoPlayer.currentTime || 0) + deltaSeconds
        )
      );
      videoPlayer.currentTime = next;
      dispatch(
        setProgress({ currentTime: next, duration: videoPlayer.duration || undefined })
      );
    } catch {
      // Ignore
    }
  };

  const seekTo = (seconds: number) => {
    try {
      const clamped = Math.max(0, seconds);
      videoPlayer.currentTime = clamped;
      dispatch(
        setProgress({ currentTime: clamped, duration: videoPlayer.duration || undefined })
      );
    } catch {
      // Ignore
    }
  };

  const togglePlayPause = () => {
    dispatch(setPlaying(!isPlaying));
  };

  return (
    <PlayerContext.Provider
      value={{ videoPlayer, seekBy, seekTo, togglePlayPause }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function useGlobalPlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('useGlobalPlayer must be used inside PlayerProvider');
  }
  return ctx;
}
