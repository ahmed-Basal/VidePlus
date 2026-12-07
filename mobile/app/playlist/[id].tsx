import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ListVideo, Trash2 } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { VideoCard } from '@/components/VideoCard';
import { getApiErrorMessage } from '@/lib/errors';
import {
  useGetPlaylistByIdQuery,
  useRemoveVideoFromPlaylistMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { startVideo } from '@/store/slices/playerSlice';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

export default function PlaylistDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlistId = Number(id);
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();

  const { data, isLoading, refetch } = useGetPlaylistByIdQuery(playlistId, {
    skip: !Number.isFinite(playlistId) || playlistId <= 0,
  });
  const [removeVideo] = useRemoveVideoFromPlaylistMutation();

  const handleRemove = async (videoId: number) => {
    try {
      await removeVideo({ playlistId, videoId }).unwrap();
      dispatch(addToast({ message: 'Removed from playlist', type: 'info' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Remove failed'),
          type: 'error',
        })
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Stack.Screen options={{ title: data?.name ?? 'Playlist' }} />

      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => String(item.id)}
          onRefresh={refetch}
          refreshing={isLoading}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={{ position: 'relative' }}>
              <VideoCard
                video={item}
                onPress={() => {
                  dispatch(
                    startVideo({
                      video: {
                        id: item.id,
                        title: item.title,
                        thumbnailUrl: item.thumbnailUrl,
                        channelId: item.channelId,
                        channelName: item.channelName,
                      },
                    })
                  );
                  router.push(`/watch/${item.id}` as never);
                }}
              />
              <TouchableOpacity
                onPress={() => handleRemove(item.id)}
                style={[styles.removeBtn, { backgroundColor: theme.surfaceElevated }]}
              >
                <Trash2 size={15} color={theme.danger} />
                <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600' }}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon={<ListVideo size={26} color={theme.textMuted} />}
              title="Playlist is empty"
              subtitle="Save videos here from any Watch screen."
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 16, gap: 6 },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginTop: -10,
    marginBottom: 14,
  },
});
