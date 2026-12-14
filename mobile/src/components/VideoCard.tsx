import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { observer } from 'mobx-react-lite';
import { Check, ListMusic, PlaySquare } from 'lucide-react-native';
import {
  formatRelativeDate,
  formatViews,
  isYouTubeUrl,
  resolveMediaUrl,
} from '@/lib/format';
import { watchQueueStore } from '@/mobx/watchQueueStore';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';
import type { VideoCardDto } from '@/types/api';

interface VideoCardProps {
  video: VideoCardDto;
  onPress: () => void;
  compact?: boolean;
}

export const VideoCard = observer(function VideoCard({
  video,
  onPress,
  compact = false,
}: VideoCardProps) {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const thumbUri = resolveMediaUrl(video.thumbnailUrl, apiBaseUrl);
  const avatarUri = video.channelAvatarUrl
    ? resolveMediaUrl(video.channelAvatarUrl, apiBaseUrl)
    : '';
  const yt = video.isYouTube ?? isYouTubeUrl(video.videoUrl);
  const initial = (video.channelName || 'V').charAt(0).toUpperCase();
  const inQueue = watchQueueStore.isInQueue(video.id);

  const handleOpenChannel = () => {
    router.push(`/channel/${video.channelId}` as never);
  };

  const handleToggleQueue = () => {
    if (inQueue) {
      watchQueueStore.openModal();
      return;
    }
    watchQueueStore.enqueue({
      id: video.id,
      title: video.title,
      thumbnailUrl: video.thumbnailUrl,
      channelId: video.channelId,
      channelName: video.channelName,
    });
    dispatch(addToast({ message: 'Added to Up Next Queue (MobX)', type: 'success' }));
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[styles.card, compact && styles.compactCard]}
    >
      <View
        style={[
          styles.thumbContainer,
          { backgroundColor: theme.surfaceElevated },
        ]}
      >
        <Image
          source={{ uri: thumbUri }}
          style={styles.thumb}
          contentFit="cover"
          transition={180}
        />
        <TouchableOpacity
          onPress={handleToggleQueue}
          activeOpacity={0.85}
          style={[
            styles.queueBtn,
            inQueue && { backgroundColor: 'rgba(220, 38, 38, 0.92)' },
          ]}
        >
          {inQueue ? (
            <Check size={12} color="#FFFFFF" />
          ) : (
            <ListMusic size={12} color="#FFFFFF" />
          )}
          <Text style={styles.badgeText}>{inQueue ? 'Queued' : '+ Queue'}</Text>
        </TouchableOpacity>
        <View style={styles.badgeRow}>
          {!!video.categoryName && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{video.categoryName}</Text>
            </View>
          )}
          {yt && (
            <View style={[styles.badge, styles.ytBadge]}>
              <PlaySquare size={11} color="#FFFFFF" />
              <Text style={styles.badgeText}>YouTube</Text>
            </View>
          )}
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          onPress={handleOpenChannel}
          activeOpacity={0.8}
          style={[styles.avatar, { backgroundColor: theme.primary }]}
          accessibilityLabel={`Open ${video.channelName} channel`}
        >
          {avatarUri ? (
            <Image
              source={{ uri: avatarUri }}
              style={styles.avatarImg}
              contentFit="cover"
            />
          ) : (
            <Text style={styles.avatarText}>{initial}</Text>
          )}
        </TouchableOpacity>
        <View style={styles.meta}>
          <Text
            style={[styles.title, { color: theme.text }]}
            numberOfLines={2}
          >
            {video.title}
          </Text>
          <View style={styles.subMetaRow}>
            <TouchableOpacity onPress={handleOpenChannel} activeOpacity={0.7}>
              <Text
                style={[styles.channelLink, { color: theme.textSecondary }]}
                numberOfLines={1}
              >
                {video.channelName}
              </Text>
            </TouchableOpacity>
            <Text
              style={[styles.subMeta, { color: theme.textMuted }]}
              numberOfLines={1}
            >
              {' '}• {formatViews(video.views)} views •{' '}
              {formatRelativeDate(video.createdAt)}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  card: {
    marginBottom: 18,
  },
  compactCard: {
    marginBottom: 14,
  },
  thumbContainer: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  badgeRow: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    gap: 6,
  },
  queueBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(9, 9, 11, 0.82)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(9, 9, 11, 0.82)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ytBadge: {
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 2,
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  meta: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  subMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 3,
  },
  channelLink: {
    fontSize: 12,
    fontWeight: '600',
  },
  subMeta: {
    fontSize: 12,
  },
});
