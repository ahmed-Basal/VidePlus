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
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  Camera,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Trash2,
  User as UserIcon,
} from 'lucide-react-native';
import { ConfirmModal } from '@/components/ConfirmModal';
import { EmptyState } from '@/components/EmptyState';
import { getApiErrorMessage } from '@/lib/errors';
import { formatRelativeDate, resolveMediaUrl } from '@/lib/format';
import { uploadMediaWithProgress } from '@/lib/uploadMedia';
import { watchQueueStore } from '@/mobx/watchQueueStore';
import { performSingleFlightRefresh } from '@/store/api/baseQuery';
import {
  useChangePasswordMutation,
  useDeleteMyAccountMutation,
  useGetSessionsQuery,
  useRevokeOtherSessionsMutation,
  useRevokeSessionMutation,
  useUpdateProfileMutation,
  vidpulseApi,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logoutSession, setCredentials } from '@/store/slices/authSlice';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

type SettingsTab = 'profile' | 'security' | 'danger';

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();

  const user = useAppSelector((s) => s.auth.user);
  const accessToken = useAppSelector((s) => s.auth.accessToken);
  const refreshToken = useAppSelector((s) => s.auth.refreshToken);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);
  const playerMode = useAppSelector((s) => s.player.mode);

  const [tab, setTab] = useState<SettingsTab>('profile');

  // Profile state
  const [name, setName] = useState('');
  const [userName, setUserName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Danger zone state
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmRevokeOthersOpen, setConfirmRevokeOthersOpen] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name ?? '');
      setUserName(user.userName ?? '');
      setBio(user.bio ?? '');
      setAvatarUrl(user.avatarUrl ?? '');
    }
  }, [user]);

  const {
    data: sessions = [],
    isLoading: loadingSessions,
    refetch: refetchSessions,
  } = useGetSessionsQuery(refreshToken, { skip: !user });

  const [updateProfile, { isLoading: savingProfile }] = useUpdateProfileMutation();
  const [changePassword, { isLoading: changingPassword }] =
    useChangePasswordMutation();
  const [revokeSession] = useRevokeSessionMutation();
  const [revokeOtherSessions, { isLoading: revokingOthers }] =
    useRevokeOtherSessionsMutation();
  const [deleteMyAccount, { isLoading: deletingAccount }] =
    useDeleteMyAccountMutation();

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bg }]}>
        <EmptyState
          icon={<UserIcon size={28} color={theme.primaryBright} />}
          title="Sign in to manage account settings"
          subtitle="Edit your profile, change password, or manage active sessions."
          actionLabel="Sign In"
          onAction={() => router.push('/(auth)/login' as never)}
        />
      </View>
    );
  }

  const handlePickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      dispatch(
        addToast({
          message: 'Media library permission is required.',
          type: 'error',
        })
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const fileName = asset.fileName || `avatar-${Date.now()}.jpg`;
    const mimeType = asset.mimeType || 'image/jpeg';

    try {
      setUploadingAvatar(true);
      const res = await uploadMediaWithProgress({
        apiBaseUrl,
        kind: 'image',
        fileUri: asset.uri,
        fileName,
        mimeType,
        accessToken,
        onUnauthorizedRefresh: async () => {
          const auth = await performSingleFlightRefresh(apiBaseUrl, refreshToken);
          if (auth) {
            dispatch(setCredentials(auth));
            return auth.accessToken;
          }
          return null;
        },
      });
      setAvatarUrl(res.url);
      dispatch(
        addToast({
          message: 'Avatar uploaded! Tap Save Profile to apply.',
          type: 'success',
        })
      );
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Avatar upload failed'),
          type: 'error',
        })
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    if (name.trim().length < 2) {
      dispatch(
        addToast({
          message: 'Display name must be at least 2 characters.',
          type: 'error',
        })
      );
      return;
    }
    if (userName.trim().length < 3) {
      dispatch(
        addToast({
          message: 'Username must be 3–30 alphanumeric or underscore characters.',
          type: 'error',
        })
      );
      return;
    }
    try {
      await updateProfile({
        name: name.trim(),
        userName: userName.trim(),
        bio: bio.trim(),
        avatarUrl: avatarUrl.trim(),
      }).unwrap();
      dispatch(addToast({ message: 'Profile updated!', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Could not update profile'),
          type: 'error',
        })
      );
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      dispatch(
        addToast({
          message: 'Please fill in current and new passwords.',
          type: 'error',
        })
      );
      return;
    }
    if (newPassword.length < 6) {
      dispatch(
        addToast({
          message: 'New password must be at least 6 characters.',
          type: 'error',
        })
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      dispatch(
        addToast({
          message: 'New passwords do not match.',
          type: 'error',
        })
      );
      return;
    }
    try {
      const res = await changePassword({
        currentPassword,
        newPassword,
        currentRefreshToken: refreshToken,
      }).unwrap();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      dispatch(
        addToast({
          message: res.message || 'Password changed successfully!',
          type: 'success',
        })
      );
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Password change failed'),
          type: 'error',
        })
      );
    }
  };

  const handleRevokeSession = async (id: number) => {
    try {
      await revokeSession(id).unwrap();
      dispatch(addToast({ message: 'Session revoked', type: 'info' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Failed to revoke session'),
          type: 'error',
        })
      );
    }
  };

  const executeRevokeOthers = async () => {
    try {
      const res = await revokeOtherSessions(refreshToken).unwrap();
      setConfirmRevokeOthersOpen(false);
      dispatch(
        addToast({
          message: `Signed out ${res.revokedCount} other session(s)`,
          type: 'info',
        })
      );
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Failed to sign out other devices'),
          type: 'error',
        })
      );
    }
  };

  const executeDeleteAccount = async () => {
    if (!deletePassword) {
      dispatch(
        addToast({ message: 'Enter your password to confirm.', type: 'error' })
      );
      return;
    }
    try {
      await deleteMyAccount({ password: deletePassword }).unwrap();
      setConfirmDeleteOpen(false);
      await dispatch(logoutSession());
      watchQueueStore.clear();
      dispatch(vidpulseApi.util.resetApiState());
      dispatch(
        addToast({ message: 'Your account has been deleted.', type: 'info' })
      );
      router.replace('/(tabs)' as never);
    } catch (err) {
      setConfirmDeleteOpen(false);
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Account deletion failed'),
          type: 'error',
        })
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* Segmented Tabs */}
      <View style={[styles.tabsRow, { borderBottomColor: theme.border }]}>
        {(
          [
            { key: 'profile', label: 'Profile' },
            { key: 'security', label: 'Security' },
            { key: 'danger', label: 'Danger Zone' },
          ] as const
        ).map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[
                styles.tabBtn,
                active && {
                  borderBottomColor:
                    t.key === 'danger' ? theme.danger : theme.primary,
                  borderBottomWidth: 2,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  {
                    color: active
                      ? t.key === 'danger'
                        ? theme.danger
                        : theme.text
                      : theme.textMuted,
                  },
                ]}
              >
                {t.label}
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
        {tab === 'profile' && (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Profile Details
            </Text>

            <View style={styles.avatarRow}>
              <View
                style={[
                  styles.avatarCircle,
                  { backgroundColor: theme.primary, borderColor: theme.border },
                ]}
              >
                {avatarUrl ? (
                  <Image
                    source={{ uri: resolveMediaUrl(avatarUrl, apiBaseUrl) }}
                    style={styles.avatarImg}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={styles.avatarInitial}>
                    {(name || user.name || 'V').charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                onPress={() => void handlePickAvatar()}
                disabled={uploadingAvatar}
                style={[
                  styles.pickBtn,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Camera size={15} color={theme.text} />
                )}
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
                  Upload Avatar
                </Text>
              </TouchableOpacity>
              {!!avatarUrl && (
                <TouchableOpacity
                  onPress={() => setAvatarUrl('')}
                  style={[
                    styles.pickBtn,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600' }}>
                    Remove
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={[styles.label, { color: theme.textSecondary, marginTop: 14 }]}>
              Display Name
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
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
              Username
            </Text>
            <TextInput
              value={userName}
              onChangeText={setUserName}
              autoCapitalize="none"
              autoCorrect={false}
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
              Bio
            </Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              multiline
              numberOfLines={3}
              placeholder="Tell viewers about yourself..."
              placeholderTextColor={theme.textMuted}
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
              onPress={handleSaveProfile}
              disabled={savingProfile || uploadingAvatar}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              {savingProfile ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Save Profile</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {tab === 'security' && (
          <>
            {/* Change Password */}
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.cardHeader}>
                <KeyRound size={17} color={theme.primaryBright} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Change Password
                </Text>
              </View>

              <Text style={[styles.label, { color: theme.textSecondary }]}>
                Current Password
              </Text>
              <TextInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                placeholder="Enter current password"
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

              <Text style={[styles.label, { color: theme.textSecondary, marginTop: 10 }]}>
                New Password
              </Text>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                placeholder="At least 6 characters"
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

              <Text style={[styles.label, { color: theme.textSecondary, marginTop: 10 }]}>
                Confirm New Password
              </Text>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                placeholder="Repeat new password"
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
                onPress={handleChangePassword}
                disabled={changingPassword}
                style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
              >
                {changingPassword ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Update Password</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Active Sessions */}
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.sessionTopRow}>
                <View style={styles.cardHeader}>
                  <MonitorSmartphone size={17} color={theme.primaryBright} />
                  <Text style={[styles.sectionTitle, { color: theme.text }]}>
                    Active Sessions ({sessions.length})
                  </Text>
                </View>
                <TouchableOpacity onPress={() => refetchSessions()}>
                  <Text style={{ color: theme.primaryBright, fontSize: 12, fontWeight: '700' }}>
                    Refresh
                  </Text>
                </TouchableOpacity>
              </View>

              {sessions.length > 1 && (
                <TouchableOpacity
                  onPress={() => setConfirmRevokeOthersOpen(true)}
                  disabled={revokingOthers}
                  style={[
                    styles.secondaryDangerBtn,
                    { borderColor: theme.border, backgroundColor: theme.surfaceElevated },
                  ]}
                >
                  <LogOut size={14} color={theme.danger} />
                  <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>
                    Sign Out Other Devices
                  </Text>
                </TouchableOpacity>
              )}

              {loadingSessions ? (
                <ActivityIndicator color={theme.primary} style={{ marginVertical: 16 }} />
              ) : sessions.length === 0 ? (
                <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                  No active refresh sessions recorded.
                </Text>
              ) : (
                sessions.map((s) => (
                  <View
                    key={s.id}
                    style={[styles.sessionRow, { borderTopColor: theme.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.sessionDevice, { color: theme.text }]}
                        numberOfLines={2}
                      >
                        {s.deviceInfo || 'Unknown Device'}
                        {s.isCurrent ? ' (Current)' : ''}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>
                        {s.ipAddress || 'IP hidden'} • Signed in{' '}
                        {formatRelativeDate(s.createdAt)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => void handleRevokeSession(s.id)}
                      style={[
                        styles.revokeBtn,
                        { backgroundColor: theme.primarySoft },
                      ]}
                    >
                      <Text style={{ color: theme.danger, fontSize: 11, fontWeight: '700' }}>
                        Revoke
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          </>
        )}

        {tab === 'danger' && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.surface,
                borderColor: theme.danger,
              },
            ]}
          >
            <View style={styles.cardHeader}>
              <AlertTriangle size={18} color={theme.danger} />
              <Text style={[styles.sectionTitle, { color: theme.danger }]}>
                Delete Account
              </Text>
            </View>
            <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 19 }}>
              Permanently deletes your account, channel, uploaded videos, comments,
              watch history, playlists, and active sessions. This action cannot be
              undone.
            </Text>

            <Text style={[styles.label, { color: theme.textSecondary, marginTop: 14 }]}>
              Confirm with Password
            </Text>
            <TextInput
              value={deletePassword}
              onChangeText={setDeletePassword}
              secureTextEntry
              placeholder="Enter your password"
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
              onPress={() => {
                if (!deletePassword) {
                  dispatch(
                    addToast({
                      message: 'Enter your password first.',
                      type: 'error',
                    })
                  );
                  return;
                }
                setConfirmDeleteOpen(true);
              }}
              disabled={deletingAccount}
              style={[styles.dangerBtn, { backgroundColor: theme.danger }]}
            >
              <Trash2 size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Delete My Account</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      <ConfirmModal
        visible={confirmRevokeOthersOpen}
        title="Sign Out Other Devices"
        message="This will revoke all active sessions except your current one."
        confirmLabel="Sign Out Others"
        loading={revokingOthers}
        onConfirm={executeRevokeOthers}
        onCancel={() => setConfirmRevokeOthersOpen(false)}
      />

      <ConfirmModal
        visible={confirmDeleteOpen}
        title="Permanently Delete Account?"
        message="All your videos, channel data, playlists, comments, and watch history will be permanently removed."
        confirmLabel="Delete Forever"
        loading={deletingAccount}
        onConfirm={executeDeleteAccount}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
  },
  tabText: { fontSize: 13, fontWeight: '700' },
  scroll: { padding: 16, gap: 14 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarInitial: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textArea: {
    minHeight: 84,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    marginTop: 16,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtn: {
    marginTop: 16,
    height: 44,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  sessionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secondaryDangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    marginBottom: 10,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sessionDevice: { fontSize: 13, fontWeight: '600' },
  revokeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
});
