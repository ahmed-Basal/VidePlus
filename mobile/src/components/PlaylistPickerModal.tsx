import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Plus, X } from 'lucide-react-native';
import { getApiErrorMessage } from '@/lib/errors';
import {
  useAddVideoToPlaylistMutation,
  useCreatePlaylistMutation,
  useGetPlaylistsQuery,
  useRemoveVideoFromPlaylistMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

interface PlaylistPickerModalProps {
  visible: boolean;
  videoId: number;
  onClose: () => void;
}

export function PlaylistPickerModal({
  visible,
  videoId,
  onClose,
}: PlaylistPickerModalProps) {
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const { data: playlists, isLoading } = useGetPlaylistsQuery(undefined, {
    skip: !visible,
  });
  const [addVideo] = useAddVideoToPlaylistMutation();
  const [removeVideo] = useRemoveVideoFromPlaylistMutation();
  const [createPlaylist, { isLoading: creating }] = useCreatePlaylistMutation();

  const [newName, setNewName] = useState('');

  const handleToggle = async (playlistId: number, contains: boolean) => {
    try {
      if (contains) {
        await removeVideo({ playlistId, videoId }).unwrap();
        dispatch(addToast({ message: 'Removed from playlist', type: 'info' }));
      } else {
        await addVideo({ playlistId, videoId }).unwrap();
        dispatch(addToast({ message: 'Saved to playlist', type: 'success' }));
      }
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Playlist update failed'),
          type: 'error',
        })
      );
    }
  };

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (trimmed.length < 2) {
      dispatch(
        addToast({ message: 'Playlist name must be at least 2 characters.', type: 'error' })
      );
      return;
    }
    try {
      const created = await createPlaylist({ name: trimmed }).unwrap();
      await addVideo({ playlistId: created.id, videoId }).unwrap();
      setNewName('');
      dispatch(addToast({ message: `Saved to "${created.name}"`, type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Could not create playlist'),
          type: 'error',
        })
      );
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>
              Save video to...
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <X size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <ActivityIndicator color={theme.primary} style={{ marginVertical: 24 }} />
          ) : (
            <ScrollView style={styles.list}>
              {(playlists ?? []).map((p) => {
                const contains = p.videoIds.includes(videoId);
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.row, { borderColor: theme.border }]}
                    onPress={() => handleToggle(p.id, contains)}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        {
                          borderColor: contains ? theme.primary : theme.textMuted,
                          backgroundColor: contains ? theme.primary : 'transparent',
                        },
                      ]}
                    >
                      {contains && <Check size={14} color="#FFFFFF" />}
                    </View>
                    <Text style={[styles.rowText, { color: theme.text }]}>
                      {p.name}
                    </Text>
                    <Text style={[styles.countText, { color: theme.textMuted }]}>
                      {p.videoCount}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <View style={[styles.createBox, { borderTopColor: theme.border }]}>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="New playlist name..."
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleCreate}
              disabled={creating}
              style={[styles.createBtn, { backgroundColor: theme.primary }]}
            >
              {creating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Plus size={18} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    padding: 16,
    maxHeight: '72%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  list: {
    maxHeight: 260,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  countText: {
    fontSize: 13,
  },
  createBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 14,
    marginTop: 8,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  createBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
