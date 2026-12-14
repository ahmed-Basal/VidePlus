import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Radio } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { VideoFeedSkeleton } from '@/components/LoadingSkeleton';
import { VideoCard } from '@/components/VideoCard';
import { resolveMediaUrl } from '@/lib/format';
import {
  useGetSubscribedChannelsQuery,
  useGetSubscriptionsFeedQuery,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { startVideo } from '@/store/slices/playerSlice';
import { useTheme } from '@/theme/useTheme';
import type { VideoCardDto } from '@/types/api';

export default function SubscriptionsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const playerMode = useAppSelector((s) => s.player.mode);

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<VideoCardDto[]>([]);

  const { data, isLoading, isFetching, refetch } = useGetSubscriptionsFeedQuery(
    { page, pageSize: 12 },
    { skip: !user }
  );
  const { data: channelsData, refetch: refetchChannels } =
    useGetSubscribedChannelsQuery(undefined, { skip: !user });

  useEffect(() => {
    if (!data?.items) return;
    if (page === 1) {
      setItems(data.items);
    } else {
      setItems((prev) => {
        const ids = new Set(prev.map((v) => v.id));
        return [...prev, ...data.items.filter((v) => !ids.has(v.id))];
      });
    }
  }, [data, page]);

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

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>
            Subscriptions
          </Text>
        </View>
        <EmptyState
          icon={<Radio size={28} color={theme.primaryBright} />}
          title="Sign in to see your subscriptions"
          subtitle="Follow creators to get their latest uploads right here."
          actionLabel="Sign In"
          onAction={() => router.push('/(auth)/login' as never)}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          Subscriptions
        </Text>
        {!!data && (
          <View style={[styles.countPill, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.countText, { color: theme.textSecondary }]}>
              {data.subscribedChannelCount} channels
            </Text>
          </View>
        )}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: playerMode === 'mini' ? 84 : 24 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && page === 1 && !isLoading}
            onRefresh={() => {
              setPage(1);
              refetch();
              refetchChannels();
            }}
            tintColor={theme.primary}
          />
        }
        ListHeaderComponent={
          channelsData && channelsData.items.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.channelsStrip}
            >
              {channelsData.items.map((ch) => {
                const avatarUri = ch.avatarUrl
                  ? resolveMediaUrl(ch.avatarUrl, apiBaseUrl)
                  : '';
                return (
                  <TouchableOpacity
                    key={ch.id}
                    onPress={() => router.push(`/channel/${ch.id}` as never)}
                    style={styles.channelChip}
                    activeOpacity={0.8}
                  >
                    <View
                      style={[
                        styles.channelAvatar,
                        { backgroundColor: theme.primary, borderColor: theme.border },
                      ]}
                    >
                      {avatarUri ? (
                        <Image
                          source={{ uri: avatarUri }}
                          style={styles.channelAvatarImg}
                          contentFit="cover"
                        />
                      ) : (
                        <Text style={styles.channelAvatarText}>
                          {ch.name.charAt(0).toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <Text
                      style={[styles.channelChipName, { color: theme.textSecondary }]}
                      numberOfLines={1}
                    >
                      {ch.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : undefined
        }
        renderItem={({ item }) => (
          <VideoCard video={item} onPress={() => handleOpenVideo(item)} />
        )}
        onEndReached={() => {
          if (!isFetching && data && page < data.totalPages) {
            setPage((p) => p + 1);
          }
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          isFetching && page > 1 ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          isLoading ? (
            <VideoFeedSkeleton />
          ) : (
            <EmptyState
              icon={<Radio size={26} color={theme.textMuted} />}
              title="No subscription videos yet"
              subtitle="Subscribe to channels on the Home feed to see their videos here."
              actionLabel="Browse Home"
              onAction={() => router.push('/(tabs)' as never)}
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  countPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  countText: { fontSize: 12, fontWeight: '600' },
  list: { padding: 16 },
  channelsStrip: { gap: 14, paddingBottom: 16 },
  channelChip: { width: 68, alignItems: 'center', gap: 6 },
  channelAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  channelAvatarImg: { width: '100%', height: '100%' },
  channelAvatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  channelChipName: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
});
