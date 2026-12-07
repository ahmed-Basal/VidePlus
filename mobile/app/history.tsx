import React from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { History, Trash2 } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import {
  formatDuration,
  formatRelativeDate,
  formatViews,
  resolveMediaUrl,
} from '@/lib/format';
import {
  useClearHistoryMutation,
  useGetHistoryQuery,
  useRemoveHistoryItemMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

export default function HistoryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);

  const { data, isLoading, refetch } = useGetHistoryQuery();
  const [removeItem] = useRemoveHistoryItemMutation();
  const [clearAll, { isLoading: clearing }] = useClearHistoryMutation();

  const items = data?.items ?? [];

  const handleClearAll = () => {
    Alert.alert('Clear Watch History', 'Remove all videos from your history?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear All',
        style: 'destructive',
        onPress: async () => {
          await clearAll().unwrap();
          dispatch(addToast({ message: 'Watch history cleared', type: 'info' }));
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {items.length > 0 && (
        <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
          <Text style={{ color: theme.textMuted, fontSize: 13 }}>
            {items.length} watched videos
          </Text>
          <TouchableOpacity onPress={handleClearAll} disabled={clearing}>
            <Text style={{ color: theme.danger, fontSize: 13, fontWeight: '700' }}>
              Clear All
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.videoId)}
          onRefresh={refetch}
          refreshing={isLoading}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const pct =
              item.durationSeconds > 0
                ? Math.min(100, (item.progressSeconds / item.durationSeconds) * 100)
                : 0;
            return (
              <View
                style={[
                  styles.card,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <TouchableOpacity
                  onPress={() => router.push(`/watch/${item.videoId}` as never)}
                  style={styles.cardMain}
                >
                  <View style={styles.thumbWrap}>
                    <Image
                      source={{ uri: resolveMediaUrl(item.thumbnailUrl, apiBaseUrl) }}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                    {pct > 0 && (
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${pct}%`, backgroundColor: theme.primary },
                          ]}
                        />
                      </View>
                    )}
                  </View>
                  <View style={styles.meta}>
                    <Text
                      style={[styles.title, { color: theme.text }]}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>
                    <Text style={[styles.sub, { color: theme.textMuted }]}>
                      {item.channelName} • {formatViews(item.views)} views
                    </Text>
                    <Text style={[styles.sub, { color: theme.textMuted }]}>
                      {item.progressSeconds > 0
                        ? `Resumes at ${formatDuration(item.progressSeconds)}`
                        : 'Watched'}{' '}
                      • {formatRelativeDate(item.watchedAtUtc)}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => removeItem(item.videoId)}
                  hitSlop={8}
                  style={styles.deleteBtn}
                >
                  <Trash2 size={17} color={theme.textMuted} />
                </TouchableOpacity>
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon={<History size={26} color={theme.textMuted} />}
              title="No watch history"
              subtitle="Videos you watch will appear here with your resume position."
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  list: { padding: 16, gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  cardMain: { flex: 1, flexDirection: 'row', gap: 10 },
  thumbWrap: {
    width: 116,
    height: 66,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#18181B',
    position: 'relative',
  },
  thumb: { width: '100%', height: '100%' },
  progressTrack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  progressFill: { height: '100%' },
  meta: { flex: 1, justifyContent: 'center', gap: 2 },
  title: { fontSize: 14, fontWeight: '600' },
  sub: { fontSize: 11 },
  deleteBtn: { padding: 6 },
});
