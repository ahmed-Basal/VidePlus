import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  BellRing,
  Calendar,
  Eye,
  Film,
  Settings2,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { VideoFeedSkeleton } from '@/components/LoadingSkeleton';
import { VideoCard } from '@/components/VideoCard';
import { getApiErrorMessage } from '@/lib/errors';
import { formatViews, resolveMediaUrl } from '@/lib/format';
import {
  useGetPublicChannelQuery,
  useGetPublicChannelVideosQuery,
  useToggleSubscribeMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { startVideo } from '@/store/slices/playerSlice';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';
import type { VideoCardDto } from '@/types/api';

type ChannelTab = 'videos' | 'about';

export default function ChannelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const idOrHandle = typeof id === 'string' ? decodeURIComponent(id) : '';
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();

  const user = useAppSelector((s) => s.auth.user);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const playerMode = useAppSelector((s) => s.player.mode);

  const [tab, setTab] = useState<ChannelTab>('videos');
  const [sort, setSort] = useState<'newest' | 'views'>('newest');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<VideoCardDto[]>([]);

  const {
    data: channel,
    isLoading: loadingChannel,
    error: channelError,
    refetch: refetchChannel,
  } = useGetPublicChannelQuery(idOrHandle, { skip: !idOrHandle });

  const {
    data: videosData,
    isLoading: loadingVideos,
    isFetching: fetchingVideos,
    refetch: refetchVideos,
  } = useGetPublicChannelVideosQuery(
    { id: channel?.id ?? 0, sort, page, pageSize: 12 },
    { skip: !channel?.id }
  );

  const [toggleSubscribe, { isLoading: togglingSub }] =
    useToggleSubscribeMutation();

  useEffect(() => {
    setPage(1);
    setItems([]);
  }, [channel?.id, sort]);

  useEffect(() => {
    if (!videosData?.items) return;
    if (page === 1) {
      setItems(videosData.items);
    } else {
      setItems((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...videosData.items.filter((v) => !seen.has(v.id))];
      });
    }
  }, [videosData, page]);

  const handleToggleSub = async () => {
    if (!channel) return;
    if (!user) {
      dispatch(addToast({ message: 'Please sign in to subscribe.', type: 'info' }));
      router.push('/(auth)/login' as never);
      return;
    }
    try {
      const res = await toggleSubscribe({ channelId: channel.id }).unwrap();
      dispatch(
        addToast({
          message: res.isSubscribed
            ? `Subscribed to ${channel.name}`
            : `Unsubscribed from ${channel.name}`,
          type: 'info',
        })
      );
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Could not update subscription'),
          type: 'error',
        })
      );
    }
  };

  const handleOpenVideo = (video: VideoCardDto) => {
    dispatch(
      startVideo({
        video: {
          id: video.id,
          title: video.title,
          thumbnailUrl: video.thumbnailUrl,
          channelId: video.channelId,
          channelName: video.channelName,
        },
      })
    );
    router.push(`/watch/${video.id}` as never);
  };

  if (loadingChannel) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.bg }]}>
        <Stack.Screen options={{ title: 'Channel' }} />
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (channelError || !channel) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.bg }]}>
        <Stack.Screen options={{ title: 'Channel' }} />
        <EmptyState
          icon={<Users size={28} color={theme.danger} />}
          title="Channel not found"
          subtitle="This channel may have been removed or its handle changed."
          actionLabel="Retry"
          onAction={() => refetchChannel()}
        />
      </View>
    );
  }

  const bannerUri = channel.bannerUrl
    ? resolveMediaUrl(channel.bannerUrl, apiBaseUrl)
    : '';
  const avatarUri = channel.avatarUrl
    ? resolveMediaUrl(channel.avatarUrl, apiBaseUrl)
    : '';
  const initial = (channel.name || 'V').charAt(0).toUpperCase();

  const headerNode = (
    <View>
      {/* Banner */}
      <View
        style={[
          styles.banner,
          { backgroundColor: theme.surfaceElevated, borderBottomColor: theme.border },
        ]}
      >
        {bannerUri ? (
          <Image source={{ uri: bannerUri }} style={styles.bannerImg} contentFit="cover" />
        ) : null}
      </View>

      {/* Channel Identity */}
      <View style={[styles.profileSection, { borderBottomColor: theme.border }]}>
        <View style={styles.profileRow}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: theme.primary, borderColor: theme.bg },
            ]}
          >
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImg} contentFit="cover" />
            ) : (
              <Text style={styles.avatarText}>{initial}</Text>
            )}
          </View>

          <View style={styles.identityMeta}>
            <Text style={[styles.channelName, { color: theme.text }]} numberOfLines={2}>
              {channel.name}
            </Text>
            <Text style={[styles.handleText, { color: theme.textMuted }]}>
              {channel.handle ? `@${channel.handle} • ` : ''}
              {formatViews(channel.subscribersCount)} subscribers • {channel.videoCount} videos
            </Text>
          </View>
        </View>

        <View style={styles.ctaRow}>
          {channel.isOwner ? (
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/studio' as never)}
              style={[
                styles.ctaBtn,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Settings2 size={15} color={theme.text} />
              <Text style={[styles.ctaText, { color: theme.text }]}>
                Customize in Studio
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={handleToggleSub}
              disabled={togglingSub}
              style={[
                styles.ctaBtn,
                {
                  backgroundColor: channel.isSubscribed
                    ? theme.surfaceElevated
                    : theme.primary,
                  borderColor: channel.isSubscribed ? theme.border : theme.primary,
                },
              ]}
            >
              {channel.isSubscribed ? (
                <UserCheck size={15} color={theme.text} />
              ) : (
                <BellRing size={15} color="#FFFFFF" />
              )}
              <Text
                style={[
                  styles.ctaText,
                  { color: channel.isSubscribed ? theme.text : '#FFFFFF' },
                ]}
              >
                {channel.isSubscribed ? 'Subscribed' : 'Subscribe'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Tabs */}
        <View style={styles.tabsRow}>
          {(['videos', 'about'] as const).map((t) => {
            const active = tab === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setTab(t)}
                style={[
                  styles.tabBtn,
                  active && { borderBottomColor: theme.primary, borderBottomWidth: 2 },
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: active ? theme.text : theme.textMuted },
                  ]}
                >
                  {t === 'videos' ? `Videos (${channel.videoCount})` : 'About'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {tab === 'videos' ? (
        <View style={styles.sortRow}>
          {(['newest', 'views'] as const).map((s) => {
            const active = sort === s;
            return (
              <TouchableOpacity
                key={s}
                onPress={() => setSort(s)}
                style={[
                  styles.sortChip,
                  {
                    backgroundColor: active ? theme.primary : theme.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? '#FFFFFF' : theme.textMuted,
                  }}
                >
                  {s === 'newest' ? 'Latest' : 'Popular'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <View style={styles.aboutWrap}>
          <View
            style={[
              styles.aboutCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.aboutHeading, { color: theme.text }]}>
              Description
            </Text>
            <Text style={[styles.aboutBody, { color: theme.textSecondary }]}>
              {channel.about?.trim() || 'This channel has not added a description yet.'}
            </Text>
          </View>

          <View
            style={[
              styles.aboutCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.aboutHeading, { color: theme.text }]}>
              Channel Stats
            </Text>
            <View style={styles.statRow}>
              <Users size={16} color={theme.textMuted} />
              <Text style={[styles.statText, { color: theme.textSecondary }]}>
                {formatViews(channel.subscribersCount)} subscribers
              </Text>
            </View>
            <View style={styles.statRow}>
              <Film size={16} color={theme.textMuted} />
              <Text style={[styles.statText, { color: theme.textSecondary }]}>
                {channel.videoCount} videos
              </Text>
            </View>
            <View style={styles.statRow}>
              <Eye size={16} color={theme.textMuted} />
              <Text style={[styles.statText, { color: theme.textSecondary }]}>
                {formatViews(channel.totalViews)} total views
              </Text>
            </View>
            <View style={styles.statRow}>
              <Calendar size={16} color={theme.textMuted} />
              <Text style={[styles.statText, { color: theme.textSecondary }]}>
                Joined {new Date(channel.createdAt).toLocaleDateString()}
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Stack.Screen options={{ title: channel.name }} />
      <FlatList
        data={tab === 'videos' ? items : []}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={headerNode}
        contentContainerStyle={{
          paddingBottom: playerMode === 'mini' ? 88 : 28,
        }}
        refreshControl={
          <RefreshControl
            refreshing={fetchingVideos && page === 1 && !loadingVideos}
            onRefresh={() => {
              setPage(1);
              refetchChannel();
              refetchVideos();
            }}
            tintColor={theme.primary}
          />
        }
        renderItem={({ item }) => (
          <View style={styles.videoPad}>
            <VideoCard video={item} onPress={() => handleOpenVideo(item)} />
          </View>
        )}
        onEndReached={() => {
          if (
            tab === 'videos' &&
            !fetchingVideos &&
            videosData &&
            page < videosData.totalPages
          ) {
            setPage((p) => p + 1);
          }
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          tab === 'videos' && fetchingVideos && page > 1 ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          tab === 'videos' ? (
            loadingVideos ? (
              <View style={styles.videoPad}>
                <VideoFeedSkeleton />
              </View>
            ) : (
              <EmptyState
                icon={<Film size={26} color={theme.textMuted} />}
                title="No videos yet"
                subtitle="This creator hasn't uploaded any videos yet."
              />
            )
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  banner: {
    width: '100%',
    height: 112,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bannerImg: { width: '100%', height: '100%' },
  profileSection: {
    paddingHorizontal: 16,
    paddingTop: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  identityMeta: { flex: 1 },
  channelName: { fontSize: 19, fontWeight: '800' },
  handleText: { fontSize: 12, marginTop: 3 },
  ctaRow: { marginTop: 12 },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  ctaText: { fontSize: 14, fontWeight: '700' },
  tabsRow: {
    flexDirection: 'row',
    marginTop: 14,
    gap: 20,
  },
  tabBtn: {
    paddingBottom: 10,
  },
  tabText: { fontSize: 14, fontWeight: '700' },
  sortRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  sortChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  videoPad: { paddingHorizontal: 16 },
  aboutWrap: { padding: 16, gap: 12 },
  aboutCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  aboutHeading: { fontSize: 15, fontWeight: '700' },
  aboutBody: { fontSize: 13, lineHeight: 20 },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  statText: { fontSize: 13 },
});
