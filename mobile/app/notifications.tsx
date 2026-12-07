import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Bell, CheckCheck } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { formatRelativeDate, normalizeMobileRoute } from '@/lib/format';
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from '@/store/api/vidpulseApi';
import { useAppSelector } from '@/store/hooks';
import { useTheme } from '@/theme/useTheme';
import type { NotificationDto } from '@/types/api';

export default function NotificationsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { items, unreadCount, sseConnected } = useAppSelector(
    (s) => s.notifications
  );
  const { isLoading, refetch } = useGetNotificationsQuery();
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead] = useMarkAllNotificationsReadMutation();

  const handlePress = (item: NotificationDto) => {
    if (!item.isRead) {
      markRead(item.id);
    }
    const route = normalizeMobileRoute(item.linkUrl ?? item.targetUrl);
    router.push(route as never);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <View style={styles.liveRow}>
          <View
            style={[
              styles.dot,
              { backgroundColor: sseConnected ? theme.success : theme.textMuted },
            ]}
          />
          <Text style={[styles.liveText, { color: theme.textMuted }]}>
            {sseConnected ? 'Live SSE Connected' : 'Reconnecting SSE...'}
          </Text>
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity
            onPress={() => markAllRead()}
            style={styles.markAllBtn}
          >
            <CheckCheck size={16} color={theme.primaryBright} />
            <Text style={{ color: theme.primaryBright, fontSize: 13, fontWeight: '700' }}>
              Mark all read
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading && items.length === 0 ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          onRefresh={refetch}
          refreshing={isLoading}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => handlePress(item)}
              style={[
                styles.row,
                {
                  backgroundColor: item.isRead
                    ? theme.surface
                    : theme.primarySoft,
                  borderColor: item.isRead ? theme.border : theme.primary,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: theme.text }]}>
                  {item.title}
                </Text>
                <Text style={[styles.message, { color: theme.textSecondary }]}>
                  {item.message}
                </Text>
                <Text style={[styles.time, { color: theme.textMuted }]}>
                  {formatRelativeDate(item.createdAt ?? item.createdAtUtc)}
                </Text>
              </View>
              {!item.isRead && (
                <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} />
              )}
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <EmptyState
              icon={<Bell size={26} color={theme.textMuted} />}
              title="No notifications yet"
              subtitle="Likes, comments, and new uploads from subscriptions appear here in real time."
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 12, fontWeight: '600' },
  markAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  list: { padding: 16, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  title: { fontSize: 14, fontWeight: '700' },
  message: { fontSize: 13, marginTop: 2 },
  time: { fontSize: 11, marginTop: 4 },
  unreadDot: { width: 9, height: 9, borderRadius: 5 },
});
