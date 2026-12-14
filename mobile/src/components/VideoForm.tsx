import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Film, Image as ImageIcon, Link2, UploadCloud } from 'lucide-react-native';
import { getApiErrorMessage } from '@/lib/errors';
import { uploadMediaWithProgress } from '@/lib/uploadMedia';
import { performSingleFlightRefresh } from '@/store/api/baseQuery';
import { useGetCategoriesQuery } from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setCredentials } from '@/store/slices/authSlice';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';
import type { SaveVideoPayload } from '@/types/api';

interface VideoFormProps {
  initialValues?: Partial<SaveVideoPayload>;
  submitLabel: string;
  submitting: boolean;
  onSubmit: (payload: SaveVideoPayload) => Promise<void>;
}

export function VideoForm({
  initialValues,
  submitLabel,
  submitting,
  onSubmit,
}: VideoFormProps) {
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const refreshToken = useAppSelector((s) => s.auth.refreshToken);

  const { data: categories } = useGetCategoriesQuery();

  const [sourceMode, setSourceMode] = useState<'device' | 'url'>(
    initialValues?.videoUrl ? 'url' : 'device'
  );
  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [description, setDescription] = useState(initialValues?.description ?? '');
  const [categoryId, setCategoryId] = useState<number>(
    initialValues?.categoryId ?? 0
  );
  const [videoUrl, setVideoUrl] = useState(initialValues?.videoUrl ?? '');
  const [thumbnailUrl, setThumbnailUrl] = useState(
    initialValues?.thumbnailUrl ?? ''
  );

  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [imageProgress, setImageProgress] = useState<number | null>(null);

  useEffect(() => {
    if (categoryId === 0 && categories && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  const handleRefreshToken = async (): Promise<string | null> => {
    const auth = await performSingleFlightRefresh(apiBaseUrl, refreshToken);
    if (auth) {
      dispatch(setCredentials(auth));
      return auth.accessToken;
    }
    return null;
  };

  const pickAndUpload = async (kind: 'video' | 'image') => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      dispatch(
        addToast({
          message: 'Media library permission is required to pick files.',
          type: 'error',
        })
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: kind === 'video' ? ['videos'] : ['images'],
      quality: 0.9,
    });

    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const fileName =
      asset.fileName ||
      `${kind}-${Date.now()}.${kind === 'video' ? 'mp4' : 'jpg'}`;
    const mimeType =
      asset.mimeType || (kind === 'video' ? 'video/mp4' : 'image/jpeg');

    try {
      if (kind === 'video') setVideoProgress(0);
      else setImageProgress(0);

      const res = await uploadMediaWithProgress({
        apiBaseUrl,
        kind,
        fileUri: asset.uri,
        fileName,
        mimeType,
        accessToken,
        onProgress: (pct) => {
          if (kind === 'video') setVideoProgress(pct);
          else setImageProgress(pct);
        },
        onUnauthorizedRefresh: handleRefreshToken,
      });

      if (kind === 'video') {
        setVideoUrl(res.url);
        dispatch(addToast({ message: 'Video uploaded!', type: 'success' }));
      } else {
        setThumbnailUrl(res.url);
        dispatch(addToast({ message: 'Thumbnail uploaded!', type: 'success' }));
      }
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Upload failed'),
          type: 'error',
        })
      );
    } finally {
      if (kind === 'video') setVideoProgress(null);
      else setImageProgress(null);
    }
  };

  const handleSave = async () => {
    const t = title.trim();
    if (t.length < 3 || t.length > 150) {
      dispatch(
        addToast({
          message: 'Title must be between 3 and 150 characters.',
          type: 'error',
        })
      );
      return;
    }
    if (!categoryId) {
      dispatch(addToast({ message: 'Please select a category.', type: 'error' }));
      return;
    }
    if (!videoUrl.trim()) {
      dispatch(
        addToast({
          message: 'Upload a video or paste a YouTube / media URL.',
          type: 'error',
        })
      );
      return;
    }

    await onSubmit({
      title: t,
      description: description.trim(),
      categoryId,
      videoUrl: videoUrl.trim(),
      thumbnailUrl: thumbnailUrl.trim() || null,
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {/* Source Mode Toggle */}
      <View style={styles.modeRow}>
        <TouchableOpacity
          onPress={() => setSourceMode('device')}
          style={[
            styles.modeBtn,
            {
              backgroundColor:
                sourceMode === 'device' ? theme.primary : theme.surfaceElevated,
              borderColor:
                sourceMode === 'device' ? theme.primary : theme.border,
            },
          ]}
        >
          <UploadCloud
            size={16}
            color={sourceMode === 'device' ? '#FFFFFF' : theme.textSecondary}
          />
          <Text
            style={{
              color: sourceMode === 'device' ? '#FFFFFF' : theme.textSecondary,
              fontWeight: '700',
              fontSize: 13,
            }}
          >
            Upload from Phone
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setSourceMode('url')}
          style={[
            styles.modeBtn,
            {
              backgroundColor:
                sourceMode === 'url' ? theme.primary : theme.surfaceElevated,
              borderColor: sourceMode === 'url' ? theme.primary : theme.border,
            },
          ]}
        >
          <Link2
            size={16}
            color={sourceMode === 'url' ? '#FFFFFF' : theme.textSecondary}
          />
          <Text
            style={{
              color: sourceMode === 'url' ? '#FFFFFF' : theme.textSecondary,
              fontWeight: '700',
              fontSize: 13,
            }}
          >
            YouTube / URL
          </Text>
        </TouchableOpacity>
      </View>

      {sourceMode === 'device' ? (
        <View
          style={[
            styles.uploadCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <TouchableOpacity
            onPress={() => pickAndUpload('video')}
            disabled={videoProgress !== null}
            style={[
              styles.pickBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <Film size={20} color={theme.primaryBright} />
            <Text style={[styles.pickText, { color: theme.text }]}>
              {videoProgress !== null
                ? `Uploading Video... ${videoProgress}%`
                : videoUrl
                  ? 'Video Ready (Tap to Replace)'
                  : 'Select Video from Gallery'}
            </Text>
          </TouchableOpacity>

          {videoProgress !== null && (
            <View style={[styles.barTrack, { backgroundColor: theme.surfaceMuted }]}>
              <View
                style={[
                  styles.barFill,
                  { width: `${videoProgress}%`, backgroundColor: theme.primary },
                ]}
              />
            </View>
          )}

          <TouchableOpacity
            onPress={() => pickAndUpload('image')}
            disabled={imageProgress !== null}
            style={[
              styles.pickBtn,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.border,
              },
            ]}
          >
            <ImageIcon size={20} color={theme.textSecondary} />
            <Text style={[styles.pickText, { color: theme.text }]}>
              {imageProgress !== null
                ? `Uploading Thumbnail... ${imageProgress}%`
                : thumbnailUrl
                  ? 'Thumbnail Ready (Tap to Replace)'
                  : 'Select Thumbnail Image (Optional)'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Video URL (YouTube or MP4)
          </Text>
          <TextInput
            value={videoUrl}
            onChangeText={setVideoUrl}
            placeholder="https://www.youtube.com/watch?v=..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          />

          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Thumbnail URL (Optional)
          </Text>
          <TextInput
            value={thumbnailUrl}
            onChangeText={setThumbnailUrl}
            placeholder="https://..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          />
        </View>
      )}

      <Text style={[styles.label, { color: theme.textSecondary }]}>Title</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Give your video a title (3-150 chars)"
        placeholderTextColor={theme.textMuted}
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      />

      <Text style={[styles.label, { color: theme.textSecondary }]}>
        Description
      </Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Describe your video..."
        placeholderTextColor={theme.textMuted}
        multiline
        numberOfLines={4}
        style={[
          styles.textArea,
          {
            color: theme.text,
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      />

      <Text style={[styles.label, { color: theme.textSecondary }]}>Category</Text>
      <View style={styles.catGrid}>
        {(categories ?? []).map((c) => {
          const active = categoryId === c.id;
          return (
            <TouchableOpacity
              key={c.id}
              onPress={() => setCategoryId(c.id)}
              style={[
                styles.catChip,
                {
                  backgroundColor: active ? theme.primary : theme.surfaceElevated,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '600',
                  color: active ? '#FFFFFF' : theme.textSecondary,
                }}
              >
                {c.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        onPress={handleSave}
        disabled={submitting || videoProgress !== null || imageProgress !== null}
        style={[styles.submitBtn, { backgroundColor: theme.primary }]}
      >
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.submitText}>{submitLabel}</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, gap: 12, paddingBottom: 36 },
  modeRow: { flexDirection: 'row', gap: 10 },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  uploadCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 10,
    borderWidth: 1,
  },
  pickText: { fontSize: 13, fontWeight: '600' },
  barTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%' },
  label: { fontSize: 13, fontWeight: '600', marginTop: 4 },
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
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  submitBtn: {
    marginTop: 10,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
