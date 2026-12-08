import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  Clock,
  Film,
  PlaySquare,
  Search,
  X,
} from 'lucide-react-native';
import { EmailVerificationBanner } from '@/components/EmailVerificationBanner';
import { EmptyState } from '@/components/EmptyState';
import { VideoFeedSkeleton } from '@/components/LoadingSkeleton';
import { QueueHeaderButton } from '@/components/QueueButton';
import { VideoCard } from '@/components/VideoCard';
import { useGetVideosFeedQuery } from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { startVideo } from '@/store/slices/playerSlice';
import { addSearchHistory, removeSearchHistory } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';
import type { VideoCardDto } from '@/types/api';

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();

  const user = useAppSelector((s) => s.auth.user);
  const unreadCount = useAppSelector((s) => s.notifications.unreadCount);
  const sseConnected = useAppSelector((s) => s.notifications.sseConnected);
  const searchHistory = useAppSelector((s) => s.ui.searchHistory);
  const playerMode = useAppSelector((s) => s.player.mode);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  );
  const [sort, setSort] = useState<'newest' | 'views'>('newest');
  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<VideoCardDto[]>([]);

  const { data, isLoading, isFetching, refetch, error } = useGetVideosFeedQuery({
    search: submittedSearch || undefined,
    categoryId: selectedCategoryId,
    sort,
    page,
    pageSize: 12,
  });

  useEffect(() => {
    if (!data?.items) return;
    if (page === 1) {
      setAccumulated(data.items);
    } else {
      setAccumulated((prev) => {
        const existingIds = new Set(prev.map((v) => v.id));
        const next = data.items.filter((v) => !existingIds.has(v.id));
        return [...prev, ...next];
      });
    }
  }, [data, page]);

  const resetAndFetch = (nextSearch: string, nextCat: number | null, nextSort: 'newest' | 'views') => {
    setPage(1);
    setAccumulated([]);
    setSubmittedSearch(nextSearch);
    setSelectedCategoryId(nextCat);
    setSort(nextSort);
  };

  const handleSubmitSearch = () => {
    const term = searchInput.trim();
    if (term) {
      dispatch(addSearchHistory(term));
    }
    setSearchOpen(false);
    resetAndFetch(term, selectedCategoryId, sort);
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

  const handleLoadMore = () => {
    if (!isFetching && data && page < data.totalPages) {
      setPage((p) => p + 1);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      {/* Branded Top Bar */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View style={styles.brandRow}>
          <View style={[styles.logoBox, { backgroundColor: theme.primary }]}>
            <PlaySquare size={18} color="#FFFFFF" />
          </View>
          <Text style={[styles.brandText, { color: theme.text }]}>
            Vid<Text style={{ color: theme.primaryBright }}>Pulse</Text>
          </Text>
        </View>

        <View style={styles.headerActions}>
          <QueueHeaderButton />
          <TouchableOpacity
            onPress={() => setSearchOpen((prev) => !prev)}
            style={[styles.iconBtn, { backgroundColor: theme.surfaceElevated }]}
            accessibilityLabel="Search videos"
          >
            {searchOpen ? (
              <X size={20} color={theme.text} />
            ) : (
              <Search size={20} color={theme.text} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              router.push((user ? '/notifications' : '/(auth)/login') as never)
            }
            style={[styles.iconBtn, { backgroundColor: theme.surfaceElevated }]}
            accessibilityLabel="Notifications"
          >
            <Bell size={20} color={theme.text} />
            {sseConnected && <View style={styles.liveDot} />}
            {unreadCount > 0 && (
              <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                <Text style={styles.badgeText}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Expandable Search Bar + History */}
      {searchOpen && (
        <View
          style={[
            styles.searchPanel,
            { backgroundColor: theme.surface, borderBottomColor: theme.border },
          ]}
        >
          <View style={styles.searchInputRow}>
            <TextInput
              value={searchInput}
              onChangeText={setSearchInput}
              onSubmitEditing={handleSubmitSearch}
              placeholder="Search videos, channels..."
              placeholderTextColor={theme.textMuted}
              returnKeyType="search"
              autoFocus
              style={[
                styles.searchInput,
                {
                  color: theme.text,
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleSubmitSearch}
              style={[styles.searchGoBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.searchGoText}>Go</Text>
            </TouchableOpacity>
          </View>

          {searchHistory.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.historyRow}
            >
              {searchHistory.map((term) => (
                <View
                  key={term}
                  style={[
                    styles.historyChip,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <TouchableOpacity
                    style={styles.historyChipTap}
                    onPress={() => {
                      setSearchInput(term);
                      setSearchOpen(false);
                      resetAndFetch(term, selectedCategoryId, sort);
                    }}
                  >
                    <Clock size={12} color={theme.textMuted} />
                    <Text style={[styles.historyText, { color: theme.textSecondary }]}>
                      {term}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => dispatch(removeSearchHistory(term))}
                    hitSlop={6}
                  >
                    <X size={12} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {/* Active Search Indicator + Category & Sort Strip */}
      <View style={styles.filtersWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillsContent}
        >
          <TouchableOpacity
            onPress={() =>
              resetAndFetch(submittedSearch, null, sort)
            }
            style={[
              styles.pill,
              {
                backgroundColor:
                  selectedCategoryId === null
                    ? theme.primary
                    : theme.surfaceElevated,
                borderColor:
                  selectedCategoryId === null ? theme.primary : theme.border,
              },
            ]}
          >
            <Text
              style={[
                styles.pillText,
                { color: selectedCategoryId === null ? '#FFFFFF' : theme.textSecondary },
              ]}
            >
              All
            </Text>
          </TouchableOpacity>

          {(data?.categories ?? []).map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => resetAndFetch(submittedSearch, cat.id, sort)}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? theme.primary : theme.surfaceElevated,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.pillText,
                    { color: active ? '#FFFFFF' : theme.textSecondary },
                  ]}
                >
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.sortRow}>
          {(['newest', 'views'] as const).map((s) => {
            const active = sort === s;
            return (
              <TouchableOpacity
                key={s}
                onPress={() => resetAndFetch(submittedSearch, selectedCategoryId, s)}
                style={[
                  styles.sortBtn,
                  {
                    backgroundColor: active
                      ? theme.primarySoft
                      : 'transparent',
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sortText,
                    { color: active ? theme.primaryBright : theme.textMuted },
                  ]}
                >
                  {s === 'newest' ? 'Newest' : 'Most Viewed'}
                </Text>
              </TouchableOpacity>
            );
          })}

          {!!submittedSearch && (
            <TouchableOpacity
              onPress={() => {
                setSearchInput('');
                resetAndFetch('', selectedCategoryId, sort);
              }}
              style={[styles.clearSearchPill, { borderColor: theme.border }]}
            >
              <Text style={[styles.clearSearchText, { color: theme.text }]}>
                &quot;{submittedSearch}&quot;
              </Text>
              <X size={13} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Main Feed */}
      <FlatList
        data={accumulated}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: playerMode === 'mini' ? 84 : 24 },
        ]}
        ListHeaderComponent={<EmailVerificationBanner />}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && page === 1 && !isLoading}
            onRefresh={() => {
              setPage(1);
              refetch();
            }}
            tintColor={theme.primary}
          />
        }
        renderItem={({ item }) => (
          <VideoCard video={item} onPress={() => handleOpenVideo(item)} />
        )}
        onEndReached={handleLoadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          isFetching && page > 1 ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          isLoading ? (
            <VideoFeedSkeleton />
          ) : error ? (
            <EmptyState
              icon={<Film size={26} color={theme.danger} />}
              title="Could not load videos"
              subtitle="Check your network or switch Backend Server in Library."
              actionLabel="Retry"
              onAction={() => refetch()}
            />
          ) : (
            <EmptyState
              icon={<Film size={26} color={theme.textMuted} />}
              title="No videos found"
              subtitle="Try clearing your search or choosing another category."
              actionLabel={
                submittedSearch || selectedCategoryId ? 'Reset Filters' : undefined
              }
              onAction={() => {
                setSearchInput('');
                resetAndFetch('', null, 'newest');
              }}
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
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  liveDot: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  searchPanel: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  searchInputRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  searchGoBtn: {
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchGoText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  historyRow: { gap: 8 },
  historyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  historyChipTap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  historyText: { fontSize: 12, fontWeight: '500' },
  filtersWrap: { paddingTop: 10, paddingBottom: 6, gap: 8 },
  pillsContent: { paddingHorizontal: 16, gap: 8 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  pillText: { fontSize: 13, fontWeight: '600' },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
  sortBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  sortText: { fontSize: 12, fontWeight: '600' },
  clearSearchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  clearSearchText: { fontSize: 12, fontWeight: '500' },
  listContent: { paddingHorizontal: 16, paddingTop: 10 },
});
