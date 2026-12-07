import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { VideoForm } from '@/components/VideoForm';
import { getApiErrorMessage } from '@/lib/errors';
import {
  useGetVideoByIdQuery,
  useUpdateVideoMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';
import type { SaveVideoPayload } from '@/types/api';

export default function EditVideoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const videoId = Number(id);
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();

  const { data: video, isLoading } = useGetVideoByIdQuery(videoId, {
    skip: !Number.isFinite(videoId) || videoId <= 0,
  });
  const [updateVideo, { isLoading: updating }] = useUpdateVideoMutation();

  const handleSubmit = async (payload: SaveVideoPayload) => {
    try {
      await updateVideo({ id: videoId, data: payload }).unwrap();
      dispatch(addToast({ message: 'Video updated!', type: 'success' }));
      router.back();
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Update failed'),
          type: 'error',
        })
      );
    }
  };

  if (isLoading || !video) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <VideoForm
        initialValues={{
          title: video.title,
          description: video.description,
          categoryId: video.categoryId,
          videoUrl: video.videoUrl,
          thumbnailUrl: video.thumbnailUrl,
        }}
        submitLabel="Save Changes"
        submitting={updating}
        onSubmit={handleSubmit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
