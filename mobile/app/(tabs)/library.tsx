import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  ChevronRight,
  Clock,
  History,
  ListVideo,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Server,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  Tv,
} from 'lucide-react-native';
import { ConfirmModal } from '@/components/ConfirmModal';
import { EmailVerificationBanner } from '@/components/EmailVerificationBanner';
import { getApiErrorMessage } from '@/lib/errors';
import { DEFAULT_API_BASE_URL, resolveMediaUrl } from '@/lib/format';
import { watchQueueStore } from '@/mobx/watchQueueStore';
import {
  useCreatePlaylistMutation,
  useDeletePlaylistMutation,
  useGetPlaylistsQuery,
  vidpulseApi,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logoutSession } from '@/store/slices/authSlice';
import {
  addToast,
  resetApiBaseUrl,
  setApiBaseUrl,
  toggleTheme,
} from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

export default function LibraryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();

  const user = useAppSelector((s) => s.auth.user);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const unreadCount = useAppSelector((s) => s.notifications.unreadCount);
  const playerMode = useAppSelector((s) => s.player.mode);

  const { data: playlists, isLoading: loadingPlaylists } = useGetPlaylistsQuery(
    undefined,
    { skip: !user }
  );
  const [createPlaylist, { isLoading: creatingPlaylist }] =
    useCreatePlaylistMutation();
  const [deletePlaylist, { isLoading: deletingPlaylist }] =
    useDeletePlaylistMutation();

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [customServerInput, setCustomServerInput] = useState(apiBaseUrl);
  const [pendingDeletePlaylist, setPendingDeletePlaylist] = useState<{
    id: number;
    name: string;
  } | null>(null);

  const isAdmin = user?.roles?.includes('Admin') ?? false;

  const handleLogout = async () => {
    await dispatch(logoutSession());
    dispatch(vidpulseApi.util.resetApiState());
    dispatch(addToast({ message: 'Signed out successfully', type: 'info' }));
  };

  const handleCreatePlaylist = async () => {
    const trimmed = newPlaylistName.trim();
    if (trimmed.length < 2) {
      dispatch(
        addToast({
          message: 'Playlist name must be at least 2 characters.',
          type: 'error',
        })
      );
      return;
    }
    try {
      await createPlaylist({ name: trimmed }).unwrap();
      setNewPlaylistName('');
      dispatch(addToast({ message: 'Playlist created', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Failed to create playlist'),
          type: 'error',
        })
      );
    }
  };

  const handleDeletePlaylist = (id: number, name: string) => {
    setPendingDeletePlaylist({ id, name });
  };

  const executeDeletePlaylist = async () => {
    if (!pendingDeletePlaylist) return;
    try {
      await deletePlaylist(pendingDeletePlaylist.id).unwrap();
      setPendingDeletePlaylist(null);
      dispatch(addToast({ message: 'Playlist deleted', type: 'info' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Delete failed'),
          type: 'error',
        })
      );
    }
  };

  const applyServerUrl = async (url: string) => {
    const trimmed = url.trim().replace(/\/$/, '');
    if (!trimmed) return;
    await dispatch(logoutSession());
    watchQueueStore.clear();
    dispatch(setApiBaseUrl(trimmed));
    setCustomServerInput(trimmed);
    dispatch(vidpulseApi.util.resetApiState());
    dispatch(
      addToast({
        message: `Backend switched to ${trimmed} (session cleared)`,
        type: 'info',
      })
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          Library &amp; Settings
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: playerMode === 'mini' ? 88 : 28 },
        ]}
      >
        <EmailVerificationBanner />

        {/* Account Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {user ? (
            <View style={styles.userRow}>
              <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
                {user.avatarUrl ? (
                  <Image
                    source={{ uri: resolveMediaUrl(user.avatarUrl, apiBaseUrl) }}
                    style={styles.avatarImg}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={styles.avatarText}>
                    {user.name.charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>
              <View style={styles.userMeta}>
                <Text style={[styles.userName, { color: theme.text }]}>
                  {user.name}
                </Text>
                <Text style={[styles.userSub, { color: theme.textMuted }]}>
                  @{user.userName} • {user.roles.join(', ')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleLogout}
                style={[styles.signOutBtn, { backgroundColor: theme.primarySoft }]}
              >
                <LogOut size={16} color={theme.danger} />
                <Text style={[styles.signOutText, { color: theme.danger }]}>
                  Sign Out
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.guestBox}>
              <Text style={[styles.guestTitle, { color: theme.text }]}>
                Welcome to VidPulse
              </Text>
              <Text style={[styles.guestSub, { color: theme.textMuted }]}>
                Sign in to sync watch history, playlists, subscriptions, and Creator Studio.
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/(auth)/login' as never)}
                style={[styles.signInBtn, { backgroundColor: theme.primary }]}
              >
                <LogIn size={16} color="#FFFFFF" />
                <Text style={styles.signInText}>Sign In</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Quick Links */}
        {user && (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {user.channelId && (
              <TouchableOpacity
                onPress={() => router.push(`/channel/${user.channelId}` as never)}
                style={[styles.navRow, { borderBottomColor: theme.border }]}
              >
                <Tv size={20} color={theme.textSecondary} />
                <Text style={[styles.navText, { color: theme.text }]}>
                  My Public Channel
                </Text>
                <ChevronRight size={18} color={theme.textMuted} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => router.push('/settings' as never)}
              style={[styles.navRow, { borderBottomColor: theme.border }]}
            >
              <Settings size={20} color={theme.textSecondary} />
              <Text style={[styles.navText, { color: theme.text }]}>
                Account &amp; Security Settings
              </Text>
              <ChevronRight size={18} color={theme.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/history' as never)}
              style={[styles.navRow, { borderBottomColor: theme.border }]}
            >
              <History size={20} color={theme.textSecondary} />
              <Text style={[styles.navText, { color: theme.text }]}>
                Watch History
              </Text>
              <ChevronRight size={18} color={theme.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/notifications' as never)}
              style={[
                styles.navRow,
                isAdmin ? { borderBottomColor: theme.border } : { borderBottomWidth: 0 },
              ]}
            >
              <Bell size={20} color={theme.textSecondary} />
              <Text style={[styles.navText, { color: theme.text }]}>
                Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
              </Text>
              <ChevronRight size={18} color={theme.textMuted} />
            </TouchableOpacity>

            {isAdmin && (
              <TouchableOpacity
                onPress={() => router.push('/admin' as never)}
                style={[styles.navRow, { borderBottomWidth: 0 }]}
              >
                <ShieldCheck size={20} color={theme.primaryBright} />
                <Text style={[styles.navText, { color: theme.text }]}>
                  Admin RBAC Console
                </Text>
                <ChevronRight size={18} color={theme.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Playlists Section */}
        {user && (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.sectionHeader}>
              <ListVideo size={18} color={theme.primaryBright} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                Playlists &amp; Watch Later
              </Text>
            </View>

            <View style={styles.createRow}>
              <TextInput
                value={newPlaylistName}
                onChangeText={setNewPlaylistName}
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
                onPress={handleCreatePlaylist}
                disabled={creatingPlaylist}
                style={[styles.addBtn, { backgroundColor: theme.primary }]}
              >
                {creatingPlaylist ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Plus size={18} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>

            {loadingPlaylists ? (
              <ActivityIndicator color={theme.primary} style={{ marginTop: 12 }} />
            ) : (
              (playlists ?? []).map((p) => (
                <View
                  key={p.id}
                  style={[styles.playlistRow, { borderTopColor: theme.border }]}
                >
                  <TouchableOpacity
                    onPress={() => router.push(`/playlist/${p.id}` as never)}
                    style={styles.playlistTap}
                  >
                    {p.isWatchLater ? (
                      <Clock size={18} color={theme.primaryBright} />
                    ) : (
                      <ListVideo size={18} color={theme.textSecondary} />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.playlistName, { color: theme.text }]}>
                        {p.name}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textMuted }}>
                        {p.videoCount} videos
                      </Text>
                    </View>
                  </TouchableOpacity>
                  {!p.isWatchLater && (
                    <TouchableOpacity
                      onPress={() => handleDeletePlaylist(p.id, p.name)}
                      hitSlop={8}
                    >
                      <Trash2 size={17} color={theme.textMuted} />
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {/* Appearance & Backend Switcher */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.themeRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {theme.mode === 'dark' ? (
                <Moon size={19} color={theme.textSecondary} />
              ) : (
                <Sun size={19} color={theme.warning} />
              )}
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                Dark Mode
              </Text>
            </View>
            <Switch
              value={theme.mode === 'dark'}
              onValueChange={() => {
                dispatch(toggleTheme());
              }}
              trackColor={{ false: theme.border, true: theme.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.serverBox, { borderTopColor: theme.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Server size={17} color={theme.primaryBright} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                Backend Server
              </Text>
            </View>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 4 }}>
              Active: {apiBaseUrl}
            </Text>

            <View style={styles.presetRow}>
              <TouchableOpacity
                onPress={() => applyServerUrl(DEFAULT_API_BASE_URL)}
                style={[
                  styles.presetBtn,
                  {
                    backgroundColor:
                      apiBaseUrl === DEFAULT_API_BASE_URL
                        ? theme.primarySoft
                        : theme.surfaceElevated,
                    borderColor:
                      apiBaseUrl === DEFAULT_API_BASE_URL
                        ? theme.primary
                        : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>
                  Live Azure
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => applyServerUrl('http://10.0.2.2:5000')}
                style={[
                  styles.presetBtn,
                  {
                    backgroundColor:
                      apiBaseUrl === 'http://10.0.2.2:5000'
                        ? theme.primarySoft
                        : theme.surfaceElevated,
                    borderColor:
                      apiBaseUrl === 'http://10.0.2.2:5000'
                        ? theme.primary
                        : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>
                  Emulator (:5000)
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  await dispatch(logoutSession());
                  watchQueueStore.clear();
                  dispatch(resetApiBaseUrl());
                  setCustomServerInput(DEFAULT_API_BASE_URL);
                  dispatch(vidpulseApi.util.resetApiState());
                  dispatch(
                    addToast({
                      message: 'Reset to default backend (session cleared)',
                      type: 'info',
                    })
                  );
                }}
                style={[
                  styles.presetBtn,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textMuted }}>
                  Reset
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.createRow}>
              <TextInput
                value={customServerInput}
                onChangeText={setCustomServerInput}
                placeholder="http://192.168.1.x:5000"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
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
                onPress={() => applyServerUrl(customServerInput)}
                style={[styles.applyBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
                  Apply
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      <ConfirmModal
        visible={!!pendingDeletePlaylist}
        title="Delete Playlist"
        message={
          pendingDeletePlaylist
            ? `Delete "${pendingDeletePlaylist.name}"? Videos inside will not be deleted.`
            : ''
        }
        confirmLabel="Delete"
        loading={deletingPlaylist}
        onConfirm={executeDeletePlaylist}
        onCancel={() => setPendingDeletePlaylist(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  scroll: { padding: 16, gap: 14 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  userMeta: { flex: 1 },
  userName: { fontSize: 16, fontWeight: '700' },
  userSub: { fontSize: 12, marginTop: 2 },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
  signOutText: { fontSize: 12, fontWeight: '700' },
  guestBox: { alignItems: 'flex-start', gap: 8 },
  guestTitle: { fontSize: 16, fontWeight: '700' },
  guestSub: { fontSize: 13, lineHeight: 19 },
  signInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  signInText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  navText: { flex: 1, fontSize: 15, fontWeight: '600' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  createRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  input: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtn: {
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  playlistTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  playlistName: { fontSize: 14, fontWeight: '600' },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  serverBox: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  presetRow: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  presetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
});
