import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VideoView } from 'expo-video';
import WebView from 'react-native-webview';
import {
  ChevronDown,
  Clock,
  Edit3,
  Gauge,
  ListMusic,
  ListPlus,
  Send,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react-native';
import { ConfirmModal } from '@/components/ConfirmModal';
import { EmptyState } from '@/components/EmptyState';
import { useGlobalPlayer } from '@/components/PlayerContext';
import { PlaylistPickerModal } from '@/components/PlaylistPickerModal';
import { VideoCard } from '@/components/VideoCard';
import { watchQueueStore } from '@/mobx/watchQueueStore';
import { getApiErrorMessage } from '@/lib/errors';
import {
  formatDuration,
  formatRelativeDate,
  formatViews,
  resolveMediaUrl,
  WEB_APP_BASE_URL,
} from '@/lib/format';
import {
  useAddCommentMutation,
  useDeleteCommentMutation,
  useGetHlsStatusQuery,
  useGetVideoByIdQuery,
  useToggleLikeMutation,
  useToggleSubscribeMutation,
  useToggleWatchLaterMutation,
  useUpsertHistoryMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  expandPlayer,
  minimizePlayer,
  setPlaybackRate,
  startVideo,
  updatePlayerSource,
} from '@/store/slices/playerSlice';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];

export default function WatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const videoId = Number(id);
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();

  const user = useAppSelector((s) => s.auth.user);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const playerState = useAppSelector((s) => s.player);

  const { videoPlayer, seekBy } = useGlobalPlayer();

  const { data: video, isLoading, error, refetch } = useGetVideoByIdQuery(
    videoId,
    { skip: !Number.isFinite(videoId) || videoId <= 0 }
  );

  const shouldPollHls =
    !!video && !video.isYouTube && video.hlsStatus === 'Processing';
  const { data: polledHls } = useGetHlsStatusQuery(videoId, {
    skip: !shouldPollHls,
    pollingInterval: 2500,
  });

  const effectiveHlsStatus = polledHls?.status ?? video?.hlsStatus ?? 'None';
  const effectiveHlsManifestUrl =
    polledHls?.hlsManifestUrl ?? video?.hlsManifestUrl ?? null;

  const [toggleLike] = useToggleLikeMutation();
  const [toggleSubscribe] = useToggleSubscribeMutation();
  const [toggleWatchLater] = useToggleWatchLaterMutation();
  const [addComment, { isLoading: postingComment }] = useAddCommentMutation();
  const [deleteComment, { isLoading: deletingComment }] =
    useDeleteCommentMutation();
  const [upsertHistory] = useUpsertHistoryMutation();

  const [descExpanded, setDescExpanded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [pendingDeleteCommentId, setPendingDeleteCommentId] = useState<
    number | null
  >(null);

  const lastSavedProgressRef = useRef(0);
  const progressRef = useRef({ currentTime: 0, duration: 0 });
  progressRef.current = {
    currentTime: playerState.currentTime,
    duration: playerState.duration,
  };
  const modeRef = useRef(playerState.mode);
  modeRef.current = playerState.mode;

  // Reset lastSavedProgressRef when switching videos
  useEffect(() => {
    lastSavedProgressRef.current = 0;
  }, [videoId]);

  // Sync Redux player state when video loads or HLS transcoding finishes
  useEffect(() => {
    if (!video) return;

    const hlsUrl =
      effectiveHlsStatus === 'Ready' && effectiveHlsManifestUrl
        ? resolveMediaUrl(effectiveHlsManifestUrl, apiBaseUrl)
        : null;
    const directStreamUrl = `${apiBaseUrl.replace(/\/$/, '')}/api/videos/${video.id}/stream`;
    const streamUrl = video.isYouTube ? null : hlsUrl || directStreamUrl;

    if (playerState.activeVideo?.id !== video.id) {
      dispatch(
        startVideo({
          video: {
            id: video.id,
            title: video.title,
            thumbnailUrl: video.thumbnailUrl,
            channelId: video.channelId,
            channelName: video.channelName,
          },
          isYouTube: video.isYouTube,
          streamUrl,
          embedUrl: video.embedUrl,
          resumeSeconds: video.resumeSeconds,
        })
      );
    } else {
      dispatch(expandPlayer());
      dispatch(
        updatePlayerSource({
          videoId: video.id,
          isYouTube: video.isYouTube,
          streamUrl,
          embedUrl: video.embedUrl,
          resumeSeconds: progressRef.current.currentTime > 1
            ? progressRef.current.currentTime
            : video.resumeSeconds,
        })
      );
    }
  }, [
    video,
    apiBaseUrl,
    effectiveHlsStatus,
    effectiveHlsManifestUrl,
    playerState.activeVideo?.id,
    dispatch,
  ]);

  // Record Watch History on open for YouTube videos (Web parity) & debounced progress sync for native videos
  useEffect(() => {
    if (!user || !video) return;

    if (video.isYouTube) {
      upsertHistory({
        videoId: video.id,
        progressSeconds: 0,
        durationSeconds: 0,
      }).catch(() => {});
      return;
    }

    const saveProgress = () => {
      const { currentTime: current, duration: dur } = progressRef.current;
      if (
        current >= 2 &&
        Math.abs(current - lastSavedProgressRef.current) >= 4
      ) {
        lastSavedProgressRef.current = current;
        upsertHistory({
          videoId: video.id,
          progressSeconds: Math.round(current),
          durationSeconds: Math.round(dur),
        }).catch(() => {});
      }
    };

    const interval = setInterval(saveProgress, 10_000);
    return () => {
      clearInterval(interval);
      saveProgress();
    };
  }, [user, video?.id, video?.isYouTube, upsertHistory]);

  // Minimize to MiniPlayerBar when leaving Watch screen via hardware back or swipe
  useEffect(() => {
    return () => {
      if (modeRef.current === 'full') {
        dispatch(minimizePlayer());
      }
    };
  }, [dispatch]);

  const handleMinimize = () => {
    dispatch(minimizePlayer());
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as never);
    }
  };

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playerState.playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    dispatch(setPlaybackRate(next));
    dispatch(addToast({ message: `Playback speed: ${next}x`, type: 'info' }));
  };

  const requireAuth = (action: () => void) => {
    if (!user) {
      dispatch(addToast({ message: 'Please sign in first.', type: 'info' }));
      router.push('/(auth)/login' as never);
      return;
    }
    action();
  };

  const handlePostComment = async () => {
    const content = commentText.trim();
    if (!content) return;
    requireAuth(async () => {
      try {
        await addComment({ videoId, content }).unwrap();
        setCommentText('');
      } catch (err) {
        dispatch(
          addToast({
            message: getApiErrorMessage(err, 'Comment failed'),
            type: 'error',
          })
        );
      }
    });
  };

  const handleShare = async () => {
    if (!video) return;
    await Share.share({
      message: `${video.title} — Watch on VidPulse: ${WEB_APP_BASE_URL}/watch?id=${video.id}`,
    });
  };

  const isModeratorOrAdmin =
    (user?.roles?.includes('Admin') || user?.roles?.includes('Moderator')) ??
    false;

  if (isLoading) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: theme.bg, paddingTop: insets.top },
        ]}
      >
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (error || !video) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: theme.bg, paddingTop: insets.top },
        ]}
      >
        <EmptyState
          icon={<ChevronDown size={28} color={theme.danger} />}
          title="Video unavailable"
          subtitle="It may have been removed or the server is waking up."
          actionLabel="Retry"
          onAction={() => refetch()}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Video Player Surface */}
      <View style={styles.playerBox}>
        {video.isYouTube && video.embedUrl ? (
          Platform.OS === 'web' ? (
            <iframe
              src={video.embedUrl}
              style={{ width: '100%', height: '100%', border: 0 }}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            <WebView
              source={{ uri: video.embedUrl }}
              style={styles.media}
              allowsFullscreenVideo
              javaScriptEnabled
              domStorageEnabled
            />
          )
        ) : (
          <>
            <VideoView
              player={videoPlayer}
              style={styles.media}
              nativeControls
              allowsPictureInPicture
              contentFit="contain"
            />
          </>
        )}

        {/* Top Player Overlay Controls */}
        <View style={styles.topOverlay}>
          <TouchableOpacity
            onPress={handleMinimize}
            style={styles.overlayPill}
            accessibilityLabel="Minimize to mini player"
          >
            <ChevronDown size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.overlayRight}>
            {!video.isYouTube && (
              <>
                <TouchableOpacity onPress={() => seekBy(-10)} style={styles.overlayPill}>
                  <Text style={styles.overlayText}>-10s</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => seekBy(10)} style={styles.overlayPill}>
                  <Text style={styles.overlayText}>+10s</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={cycleSpeed} style={styles.overlayPill}>
                  <Gauge size={15} color="#FFFFFF" />
                  <Text style={styles.overlayText}>{playerState.playbackRate}x</Text>
                </TouchableOpacity>
              </>
            )}
            <View style={styles.overlayPill}>
              <Text style={styles.overlayText}>
                {video.isYouTube
                  ? 'YouTube'
                  : video.hlsStatus === 'Ready'
                    ? 'HLS'
                    : 'HTTP 206'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Title & Stats */}
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setDescExpanded((p) => !p)}
          style={styles.infoBlock}
        >
          <Text style={[styles.title, { color: theme.text }]}>{video.title}</Text>
          <Text style={[styles.stats, { color: theme.textMuted }]}>
            {formatViews(video.views)} views • {formatRelativeDate(video.createdAt)} •{' '}
            {video.categoryName}
            {playerState.duration > 0
              ? ` • ${formatDuration(playerState.currentTime)} / ${formatDuration(playerState.duration)}`
              : ''}
          </Text>
          {descExpanded && !!video.description && (
            <Text style={[styles.description, { color: theme.textSecondary }]}>
              {video.description}
            </Text>
          )}
        </TouchableOpacity>

        {/* Channel Row */}
        <View
          style={[
            styles.channelRow,
            { borderColor: theme.border, backgroundColor: theme.surface },
          ]}
        >
          <TouchableOpacity
            onPress={() => router.push(`/channel/${video.channelId}` as never)}
            activeOpacity={0.8}
            style={styles.channelTap}
          >
            <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
              {video.channelAvatarUrl ? (
                <Image
                  source={{
                    uri: resolveMediaUrl(video.channelAvatarUrl, apiBaseUrl),
                  }}
                  style={styles.avatarImg}
                  contentFit="cover"
                />
              ) : (
                <Text style={styles.avatarText}>
                  {video.channelName.charAt(0).toUpperCase()}
                </Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.channelName, { color: theme.text }]}>
                {video.channelName}
              </Text>
              <Text style={[styles.subCount, { color: theme.textMuted }]}>
                {formatViews(video.subscribersCount)} subscribers
              </Text>
            </View>
          </TouchableOpacity>
          {!video.isChannelOwner && (
            <TouchableOpacity
              onPress={() =>
                requireAuth(async () => {
                  try {
                    await toggleSubscribe({
                      channelId: video.channelId,
                      videoId: video.id,
                    }).unwrap();
                  } catch (err) {
                    dispatch(
                      addToast({
                        message: getApiErrorMessage(err, 'Subscription update failed'),
                        type: 'error',
                      })
                    );
                  }
                })
              }
              style={[
                styles.subBtn,
                {
                  backgroundColor: video.isSubscribed
                    ? theme.surfaceElevated
                    : theme.primary,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text
                style={{
                  color: video.isSubscribed ? theme.text : '#FFFFFF',
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                {video.isSubscribed ? 'Subscribed' : 'Subscribe'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Action Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.actionsRow}
        >
          <TouchableOpacity
            onPress={() =>
              requireAuth(async () => {
                try {
                  await toggleLike({ videoId: video.id, isLike: true }).unwrap();
                } catch (err) {
                  dispatch(
                    addToast({
                      message: getApiErrorMessage(err, 'Could not update reaction'),
                      type: 'error',
                    })
                  );
                }
              })
            }
            style={[
              styles.actionPill,
              {
                backgroundColor: video.isLiked
                  ? theme.primarySoft
                  : theme.surfaceElevated,
                borderColor: video.isLiked ? theme.primary : theme.border,
              },
            ]}
          >
            <ThumbsUp
              size={16}
              color={video.isLiked ? theme.primaryBright : theme.text}
            />
            <Text style={[styles.actionText, { color: theme.text }]}>
              {video.likesCount}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              requireAuth(async () => {
                try {
                  await toggleLike({ videoId: video.id, isLike: false }).unwrap();
                } catch (err) {
                  dispatch(
                    addToast({
                      message: getApiErrorMessage(err, 'Could not update reaction'),
                      type: 'error',
                    })
                  );
                }
              })
            }
            style={[
              styles.actionPill,
              {
                backgroundColor: video.isDisliked
                  ? theme.primarySoft
                  : theme.surfaceElevated,
                borderColor: video.isDisliked ? theme.primary : theme.border,
              },
            ]}
          >
            <ThumbsDown
              size={16}
              color={video.isDisliked ? theme.primaryBright : theme.text}
            />
            <Text style={[styles.actionText, { color: theme.text }]}>
              {video.dislikesCount}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              requireAuth(async () => {
                try {
                  await toggleWatchLater(video.id).unwrap();
                } catch (err) {
                  dispatch(
                    addToast({
                      message: getApiErrorMessage(err, 'Watch Later update failed'),
                      type: 'error',
                    })
                  );
                }
              })
            }
            style={[
              styles.actionPill,
              {
                backgroundColor: video.isInWatchLater
                  ? theme.primarySoft
                  : theme.surfaceElevated,
                borderColor: video.isInWatchLater ? theme.primary : theme.border,
              },
            ]}
          >
            <Clock
              size={16}
              color={video.isInWatchLater ? theme.primaryBright : theme.text}
            />
            <Text style={[styles.actionText, { color: theme.text }]}>
              {video.isInWatchLater ? 'Saved' : 'Watch Later'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => requireAuth(() => setPlaylistModalOpen(true))}
            style={[
              styles.actionPill,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <ListPlus size={16} color={theme.text} />
            <Text style={[styles.actionText, { color: theme.text }]}>Save</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              const added = watchQueueStore.enqueue({
                id: video.id,
                title: video.title,
                thumbnailUrl: video.thumbnailUrl,
                channelId: video.channelId,
                channelName: video.channelName,
              });
              if (added) {
                dispatch(addToast({ message: 'Added to Up Next Queue (MobX)', type: 'success' }));
              }
              watchQueueStore.openModal();
            }}
            style={[
              styles.actionPill,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <ListMusic size={16} color={theme.text} />
            <Text style={[styles.actionText, { color: theme.text }]}>Queue</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleShare}
            style={[
              styles.actionPill,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Share2 size={16} color={theme.text} />
            <Text style={[styles.actionText, { color: theme.text }]}>Share</Text>
          </TouchableOpacity>

          {(video.isChannelOwner || user?.roles?.includes('Admin')) && (
            <TouchableOpacity
              onPress={() => router.push(`/studio/edit/${video.id}` as never)}
              style={[
                styles.actionPill,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Edit3 size={16} color={theme.text} />
              <Text style={[styles.actionText, { color: theme.text }]}>Edit</Text>
            </TouchableOpacity>
          )}
        </ScrollView>

        {/* Comments Section */}
        <View
          style={[
            styles.commentsCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Comments ({video.comments.length})
          </Text>

          <View style={styles.commentComposer}>
            <TextInput
              value={commentText}
              onChangeText={setCommentText}
              placeholder={user ? 'Add a comment...' : 'Sign in to comment...'}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.commentInput,
                {
                  color: theme.text,
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handlePostComment}
              disabled={postingComment}
              style={[styles.sendBtn, { backgroundColor: theme.primary }]}
            >
              {postingComment ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Send size={16} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>

          {video.comments.map((c) => {
            const canDelete =
              user?.id === c.appUserId ||
              video.isChannelOwner ||
              isModeratorOrAdmin;
            return (
              <View
                key={c.id}
                style={[styles.commentRow, { borderTopColor: theme.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.commentAuthor, { color: theme.textSecondary }]}>
                    {c.authorName} •{' '}
                    <Text style={{ color: theme.textMuted, fontWeight: '400' }}>
                      {formatRelativeDate(c.createdAt)}
                    </Text>
                  </Text>
                  <Text style={[styles.commentBody, { color: theme.text }]}>
                    {c.content}
                  </Text>
                </View>
                {canDelete && (
                  <TouchableOpacity
                    onPress={() => setPendingDeleteCommentId(c.id)}
                    hitSlop={8}
                  >
                    <Trash2 size={15} color={theme.textMuted} />
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>

        {/* Related Videos */}
        {video.relatedVideos.length > 0 && (
          <View style={{ marginTop: 8 }}>
            <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 12 }]}>
              Up Next
            </Text>
            {video.relatedVideos.map((rel) => (
              <VideoCard
                key={rel.id}
                video={rel}
                compact
                onPress={() => router.replace(`/watch/${rel.id}` as never)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <PlaylistPickerModal
        visible={playlistModalOpen}
        videoId={video.id}
        onClose={() => setPlaylistModalOpen(false)}
      />

      <ConfirmModal
        visible={pendingDeleteCommentId !== null}
        title="Delete Comment"
        message="Are you sure you want to remove this comment?"
        confirmLabel="Delete"
        loading={deletingComment}
        onConfirm={async () => {
          if (pendingDeleteCommentId === null) return;
          try {
            await deleteComment({
              commentId: pendingDeleteCommentId,
              videoId: video.id,
            }).unwrap();
            setPendingDeleteCommentId(null);
            dispatch(addToast({ message: 'Comment deleted', type: 'info' }));
          } catch (err) {
            dispatch(
              addToast({
                message: getApiErrorMessage(err, 'Could not delete comment'),
                type: 'error',
              })
            );
          }
        }}
        onCancel={() => setPendingDeleteCommentId(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  playerBox: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    position: 'relative',
  },
  media: { width: '100%', height: '100%' },
  topOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  overlayRight: { flexDirection: 'row', gap: 8 },
  overlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(9, 9, 11, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  overlayText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  scroll: { padding: 14, gap: 14, paddingBottom: 32 },
  infoBlock: { gap: 4 },
  title: { fontSize: 18, fontWeight: '800', lineHeight: 24 },
  stats: { fontSize: 12 },
  description: { fontSize: 13, lineHeight: 19, marginTop: 8 },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  channelTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  channelName: { fontSize: 15, fontWeight: '700' },
  subCount: { fontSize: 12 },
  subBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionsRow: { gap: 8 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionText: { fontSize: 13, fontWeight: '600' },
  commentsCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  commentComposer: { flexDirection: 'row', gap: 8 },
  commentInput: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  commentAuthor: { fontSize: 12, fontWeight: '700' },
  commentBody: { fontSize: 13, marginTop: 3, lineHeight: 18 },
});
