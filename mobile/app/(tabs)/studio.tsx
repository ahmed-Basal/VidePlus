import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3,
  Clapperboard,
  Edit3,
  Eye,
  Heart,
  MessageSquare,
  Plus,
  Trash2,
  Users,
} from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { getApiErrorMessage } from '@/lib/errors';
import { formatRelativeDate, formatViews, resolveMediaUrl } from '@/lib/format';
import {
  useDeleteVideoMutation,
  useGetMyAnalyticsQuery,
  useGetMyChannelQuery,
  useGetMyVideosQuery,
  useUpdateMyChannelMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

type StudioTab = 'analytics' | 'videos' | 'channel';

export default function StudioScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const playerMode = useAppSelector((s) => s.player.mode);

  const [tab, setTab] = useState<StudioTab>('analytics');
  const [videoSearch, setVideoSearch] = useState('');
  const [videoSort, setVideoSort] = useState<'newest' | 'views' | 'title'>('newest');

  const { data: analytics, isLoading: loadingAnalytics } = useGetMyAnalyticsQuery(
    undefined,
    { skip: !user }
  );
  const { data: myVideos, isLoading: loadingVideos } = useGetMyVideosQuery(
    { search: videoSearch || undefined, sort: videoSort, page: 1, pageSize: 30 },
    { skip: !user }
  );
  const { data: channel } = useGetMyChannelQuery(undefined, { skip: !user });
  const [updateChannel, { isLoading: savingChannel }] =
    useUpdateMyChannelMutation();
  const [deleteVideo] = useDeleteVideoMutation();

  const [channelName, setChannelName] = useState('');
  const [channelAbout, setChannelAbout] = useState('');

  useEffect(() => {
    if (channel) {
      setChannelName(channel.name);
      setChannelAbout(channel.about ?? '');
    }
  }, [channel]);

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>
            Creator Studio
          </Text>
        </View>
        <EmptyState
          icon={<Clapperboard size={28} color={theme.primaryBright} />}
          title="Sign in to access Creator Studio"
          subtitle="Upload videos, track channel analytics, and manage your content."
          actionLabel="Sign In"
          onAction={() => router.push('/(auth)/login' as never)}
        />
      </View>
    );
  }

  const handleSaveChannel = async () => {
    if (!channelName.trim()) {
      dispatch(addToast({ message: 'Channel name is required.', type: 'error' }));
      return;
    }
    try {
      await updateChannel({
        name: channelName.trim(),
        about: channelAbout.trim(),
      }).unwrap();
      dispatch(addToast({ message: 'Channel profile updated!', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Update failed'),
          type: 'error',
        })
      );
    }
  };

  const confirmDelete = (id: number, title: string) => {
    Alert.alert('Delete Video', `Are you sure you want to delete "${title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteVideo(id).unwrap();
            dispatch(addToast({ message: 'Video deleted', type: 'info' }));
          } catch (err) {
            dispatch(
              addToast({
                message: getApiErrorMessage(err, 'Delete failed'),
                type: 'error',
              })
            );
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          Creator Studio
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/studio/upload' as never)}
          style={[styles.uploadBtn, { backgroundColor: theme.primary }]}
        >
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.uploadBtnText}>Upload</Text>
        </TouchableOpacity>
      </View>

      {/* Segmented Tabs */}
      <View style={[styles.tabsRow, { borderBottomColor: theme.border }]}>
        {(['analytics', 'videos', 'channel'] as const).map((t) => {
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
                {t === 'analytics'
                  ? 'Analytics'
                  : t === 'videos'
                    ? 'My Videos'
                    : 'Channel'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: playerMode === 'mini' ? 88 : 28 },
        ]}
      >
        {tab === 'analytics' && (
          <>
            {loadingAnalytics ? (
              <ActivityIndicator color={theme.primary} style={{ marginTop: 32 }} />
            ) : analytics ? (
              <>
                <View style={styles.kpiGrid}>
                  <View
                    style={[
                      styles.kpiCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Eye size={18} color={theme.primaryBright} />
                    <Text style={[styles.kpiValue, { color: theme.text }]}>
                      {formatViews(analytics.totalViews)}
                    </Text>
                    <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                      Total Views
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.kpiCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Users size={18} color={theme.success} />
                    <Text style={[styles.kpiValue, { color: theme.text }]}>
                      {formatViews(analytics.subscribersCount)}
                    </Text>
                    <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                      Subscribers
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.kpiCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Heart size={18} color={theme.primaryBright} />
                    <Text style={[styles.kpiValue, { color: theme.text }]}>
                      {formatViews(analytics.totalLikes)}
                    </Text>
                    <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                      Total Likes
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.kpiCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <MessageSquare size={18} color={theme.warning} />
                    <Text style={[styles.kpiValue, { color: theme.text }]}>
                      {formatViews(analytics.totalComments)}
                    </Text>
                    <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                      Comments
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.sectionCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.sectionHeader}>
                    <BarChart3 size={18} color={theme.primaryBright} />
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>
                      Top Videos
                    </Text>
                  </View>
                  {analytics.topVideos.length === 0 ? (
                    <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                      No videos uploaded yet.
                    </Text>
                  ) : (
                    analytics.topVideos.map((v) => (
                      <TouchableOpacity
                        key={v.id}
                        onPress={() => router.push(`/watch/${v.id}` as never)}
                        style={[styles.topRow, { borderTopColor: theme.border }]}
                      >
                        <Text
                          style={[styles.topTitle, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {v.title}
                        </Text>
                        <Text style={[styles.topMeta, { color: theme.textMuted }]}>
                          {formatViews(v.views)} views • {v.likesCount} likes
                        </Text>
                      </TouchableOpacity>
                    ))
                  )}
                </View>

                {analytics.viewsByCategory.length > 0 && (
                  <View
                    style={[
                      styles.sectionCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 10 }]}>
                      Views by Category
                    </Text>
                    {analytics.viewsByCategory.map((c) => (
                      <View key={c.category} style={styles.catRow}>
                        <Text style={[styles.catName, { color: theme.textSecondary }]}>
                          {c.category} ({c.videoCount})
                        </Text>
                        <Text style={[styles.catViews, { color: theme.text }]}>
                          {formatViews(c.totalViews)} views
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </>
            ) : null}
          </>
        )}

        {tab === 'videos' && (
          <>
            <View style={styles.filterRow}>
              <TextInput
                value={videoSearch}
                onChangeText={setVideoSearch}
                placeholder="Filter your videos..."
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.searchInput,
                  {
                    color: theme.text,
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              />
              <View style={styles.sortChips}>
                {(['newest', 'views', 'title'] as const).map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => setVideoSort(s)}
                    style={[
                      styles.sortChip,
                      {
                        backgroundColor:
                          videoSort === s ? theme.primary : theme.surfaceElevated,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: videoSort === s ? '#FFFFFF' : theme.textMuted,
                      }}
                    >
                      {s}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {loadingVideos ? (
              <ActivityIndicator color={theme.primary} style={{ marginTop: 28 }} />
            ) : (myVideos?.items ?? []).length === 0 ? (
              <EmptyState
                icon={<Clapperboard size={26} color={theme.textMuted} />}
                title="No videos in your studio"
                actionLabel="Upload First Video"
                onAction={() => router.push('/studio/upload' as never)}
              />
            ) : (
              (myVideos?.items ?? []).map((v) => (
                <View
                  key={v.id}
                  style={[
                    styles.videoItem,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <TouchableOpacity
                    onPress={() => router.push(`/watch/${v.id}` as never)}
                    style={styles.videoRowMain}
                  >
                    <Image
                      source={{ uri: resolveMediaUrl(v.thumbnailUrl, apiBaseUrl) }}
                      style={styles.videoThumb}
                      contentFit="cover"
                    />
                    <View style={styles.videoMeta}>
                      <Text
                        style={[styles.videoTitle, { color: theme.text }]}
                        numberOfLines={2}
                      >
                        {v.title}
                      </Text>
                      <Text style={[styles.videoSub, { color: theme.textMuted }]}>
                        {formatViews(v.views)} views • {v.likesCount} likes •{' '}
                        {formatRelativeDate(v.createdAt)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <View style={styles.videoActions}>
                    <TouchableOpacity
                      onPress={() => router.push(`/studio/edit/${v.id}` as never)}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: theme.surfaceElevated },
                      ]}
                    >
                      <Edit3 size={16} color={theme.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => confirmDelete(v.id, v.title)}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: theme.primarySoft },
                      ]}
                    >
                      <Trash2 size={16} color={theme.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {tab === 'channel' && (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 14 }]}>
              Channel Settings
            </Text>
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              Channel Name
            </Text>
            <TextInput
              value={channelName}
              onChangeText={setChannelName}
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            />
            <Text style={[styles.label, { color: theme.textSecondary, marginTop: 12 }]}>
              About
            </Text>
            <TextInput
              value={channelAbout}
              onChangeText={setChannelAbout}
              multiline
              numberOfLines={4}
              style={[
                styles.textArea,
                {
                  color: theme.text,
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleSaveChannel}
              disabled={savingChannel}
              style={[styles.saveBtn, { backgroundColor: theme.primary }]}
            >
              {savingChannel ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>Save Channel</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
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
  headerTitle: { fontSize: 20, fontWeight: '800' },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  uploadBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
  },
  tabText: { fontSize: 14, fontWeight: '700' },
  scroll: { padding: 16, gap: 14 },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.4%',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  kpiValue: { fontSize: 22, fontWeight: '800' },
  kpiLabel: { fontSize: 12, fontWeight: '500' },
  sectionCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  topRow: { paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  topTitle: { fontSize: 14, fontWeight: '600' },
  topMeta: { fontSize: 12, marginTop: 2 },
  catRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  catName: { fontSize: 13, fontWeight: '500' },
  catViews: { fontSize: 13, fontWeight: '700' },
  filterRow: { gap: 10 },
  searchInput: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  sortChips: { flexDirection: 'row', gap: 8 },
  sortChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  videoItem: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  videoRowMain: { flexDirection: 'row', gap: 10 },
  videoThumb: {
    width: 112,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#18181B',
  },
  videoMeta: { flex: 1, justifyContent: 'center' },
  videoTitle: { fontSize: 14, fontWeight: '600' },
  videoSub: { fontSize: 12, marginTop: 4 },
  videoActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  actionBtn: { padding: 8, borderRadius: 8 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textArea: {
    minHeight: 96,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  saveBtn: {
    marginTop: 16,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
