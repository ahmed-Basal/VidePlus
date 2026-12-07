import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface PlayerVideoMeta {
  id: number;
  title: string;
  thumbnailUrl: string;
  channelId: number;
  channelName: string;
}

export type PlayerMode = 'hidden' | 'full' | 'mini';

export interface PlayerState {
  activeVideo: PlayerVideoMeta | null;
  mode: PlayerMode;
  isPlaying: boolean;
  playbackRate: number;
  currentTime: number;
  duration: number;
  isMuted: boolean;
  isYouTube: boolean;
  streamUrl: string | null;
  embedUrl: string | null;
}

const initialState: PlayerState = {
  activeVideo: null,
  mode: 'hidden',
  isPlaying: false,
  playbackRate: 1,
  currentTime: 0,
  duration: 0,
  isMuted: false,
  isYouTube: false,
  streamUrl: null,
  embedUrl: null,
};

const playerSlice = createSlice({
  name: 'player',
  initialState,
  reducers: {
    startVideo(
      state,
      action: PayloadAction<{
        video: PlayerVideoMeta;
        isYouTube?: boolean;
        streamUrl?: string | null;
        embedUrl?: string | null;
        resumeSeconds?: number;
      }>
    ) {
      const { video, isYouTube, streamUrl, embedUrl, resumeSeconds } =
        action.payload;
      const isSameVideo = state.activeVideo?.id === video.id;
      state.activeVideo = video;
      state.mode = 'full';
      state.isPlaying = true;
      if (!isSameVideo) {
        state.currentTime = resumeSeconds ?? 0;
        state.duration = 0;
      }
      if (isYouTube !== undefined) state.isYouTube = isYouTube;
      if (streamUrl !== undefined) state.streamUrl = streamUrl;
      if (embedUrl !== undefined) state.embedUrl = embedUrl;
    },
    updatePlayerSource(
      state,
      action: PayloadAction<{
        videoId: number;
        isYouTube: boolean;
        streamUrl: string | null;
        embedUrl: string | null;
        resumeSeconds?: number;
      }>
    ) {
      if (state.activeVideo?.id !== action.payload.videoId) return;
      state.isYouTube = action.payload.isYouTube;
      state.streamUrl = action.payload.streamUrl;
      state.embedUrl = action.payload.embedUrl;
      if (
        action.payload.resumeSeconds !== undefined &&
        action.payload.resumeSeconds > 0 &&
        state.currentTime < 2
      ) {
        state.currentTime = action.payload.resumeSeconds;
      }
    },
    setMode(state, action: PayloadAction<PlayerMode>) {
      state.mode = action.payload;
    },
    minimizePlayer(state) {
      if (state.activeVideo) {
        state.mode = 'mini';
      }
    },
    expandPlayer(state) {
      if (state.activeVideo) {
        state.mode = 'full';
      }
    },
    closePlayer(state) {
      state.activeVideo = null;
      state.mode = 'hidden';
      state.isPlaying = false;
      state.currentTime = 0;
      state.duration = 0;
      state.isYouTube = false;
      state.streamUrl = null;
      state.embedUrl = null;
    },
    setPlaying(state, action: PayloadAction<boolean>) {
      state.isPlaying = action.payload;
    },
    togglePlaying(state) {
      state.isPlaying = !state.isPlaying;
    },
    setPlaybackRate(state, action: PayloadAction<number>) {
      state.playbackRate = action.payload;
    },
    setProgress(
      state,
      action: PayloadAction<{ currentTime: number; duration?: number }>
    ) {
      state.currentTime = action.payload.currentTime;
      if (action.payload.duration !== undefined && action.payload.duration > 0) {
        state.duration = action.payload.duration;
      }
    },
    toggleMute(state) {
      state.isMuted = !state.isMuted;
    },
  },
});

export const {
  startVideo,
  updatePlayerSource,
  setMode,
  minimizePlayer,
  expandPlayer,
  closePlayer,
  setPlaying,
  togglePlaying,
  setPlaybackRate,
  setProgress,
  toggleMute,
} = playerSlice.actions;

export default playerSlice.reducer;
