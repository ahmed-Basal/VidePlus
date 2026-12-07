import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { VideoForm } from '@/components/VideoForm';
import { getApiErrorMessage } from '@/lib/errors';
import { useCreateVideoMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';
import type { SaveVideoPayload } from '@/types/api';

export default function UploadVideoScreen() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [createVideo, { isLoading }] = useCreateVideoMutation();

  const handleSubmit = async (payload: SaveVideoPayload) => {
    try {
      const created = await createVideo(payload).unwrap();
      dispatch(addToast({ message: 'Video published!', type: 'success' }));
      router.replace(`/watch/${created.id}` as never);
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Failed to publish video'),
          type: 'error',
        })
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <VideoForm
        submitLabel="Publish Video"
        submitting={isLoading}
        onSubmit={handleSubmit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
