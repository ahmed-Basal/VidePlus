import React, { useState } from 'react';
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
import { Mail, Plus, ShieldAlert, Trash2 } from 'lucide-react-native';
import { EmptyState } from '@/components/EmptyState';
import { getApiErrorMessage } from '@/lib/errors';
import {
  useCreateCategoryMutation,
  useDeleteAdminUserMutation,
  useDeleteCategoryMutation,
  useGetAdminUsersQuery,
  useGetCategoriesQuery,
  useSendAdminTestEmailMutation,
  useUpdateUserRolesMutation,
} from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

const AVAILABLE_ROLES = ['User', 'Moderator', 'Admin'] as const;

export default function AdminConsoleScreen() {
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const isAdmin = user?.roles?.includes('Admin') ?? false;

  const [tab, setTab] = useState<'users' | 'categories' | 'email'>('users');
  const [userSearch, setUserSearch] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [testEmailTo, setTestEmailTo] = useState(user?.email ?? '');
  const [emailResultText, setEmailResultText] = useState<string | null>(null);

  const { data: users, isLoading: loadingUsers } = useGetAdminUsersQuery(
    { search: userSearch || undefined },
    { skip: !isAdmin }
  );
  const { data: categories, isLoading: loadingCats } = useGetCategoriesQuery(
    undefined,
    { skip: !isAdmin }
  );

  const [updateUserRoles] = useUpdateUserRolesMutation();
  const [deleteAdminUser] = useDeleteAdminUserMutation();
  const [createCategory, { isLoading: creatingCat }] =
    useCreateCategoryMutation();
  const [deleteCategory] = useDeleteCategoryMutation();
  const [sendTestEmail, { isLoading: sendingEmail }] =
    useSendAdminTestEmailMutation();

  if (!isAdmin) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bg }]}>
        <EmptyState
          icon={<ShieldAlert size={28} color={theme.danger} />}
          title="Admin Access Required"
          subtitle="Sign in with an Administrator account to manage users, categories, and email."
        />
      </View>
    );
  }

  const handleToggleRole = async (
    targetUserId: number,
    currentRoles: string[],
    role: string
  ) => {
    const has = currentRoles.includes(role);
    const next = has
      ? currentRoles.filter((r) => r !== role)
      : [...currentRoles, role];
    if (next.length === 0) {
      dispatch(
        addToast({ message: 'User must have at least one role.', type: 'error' })
      );
      return;
    }
    try {
      await updateUserRoles({ userId: targetUserId, roles: next }).unwrap();
      dispatch(addToast({ message: 'Roles updated', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Role update failed'),
          type: 'error',
        })
      );
    }
  };

  const handleDeleteUser = (id: number, name: string) => {
    Alert.alert('Delete User', `Permanently delete "${name}" and their data?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAdminUser(id).unwrap();
            dispatch(addToast({ message: 'User deleted', type: 'info' }));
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

  const handleCreateCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) return;
    try {
      await createCategory({ name }).unwrap();
      setNewCategoryName('');
      dispatch(addToast({ message: 'Category created', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Create failed'),
          type: 'error',
        })
      );
    }
  };

  const handleSendTestEmail = async () => {
    try {
      const res = await sendTestEmail({ toEmail: testEmailTo.trim() }).unwrap();
      setEmailResultText(
        `Mode: ${res.mode} | Sent: ${res.sent ? 'Yes' : 'No'}${res.message ? ` — ${res.message}` : ''}`
      );
      dispatch(addToast({ message: 'Test email request processed', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Test email failed'),
          type: 'error',
        })
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={[styles.tabsRow, { borderBottomColor: theme.border }]}>
        {(['users', 'categories', 'email'] as const).map((t) => {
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
                style={{
                  fontWeight: '700',
                  fontSize: 13,
                  color: active ? theme.text : theme.textMuted,
                }}
              >
                {t === 'users'
                  ? 'Users & RBAC'
                  : t === 'categories'
                    ? 'Categories'
                    : 'Email Test'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {tab === 'users' && (
          <>
            <TextInput
              value={userSearch}
              onChangeText={setUserSearch}
              placeholder="Search users by name, username, email..."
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
            {loadingUsers ? (
              <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} />
            ) : (
              (users ?? []).map((u) => (
                <View
                  key={u.id}
                  style={[
                    styles.card,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.userTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.userName, { color: theme.text }]}>
                        {u.name} {u.isCurrentAdmin ? '(You)' : ''}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textMuted }}>
                        @{u.userName} • {u.email} • {u.videoCount} videos
                      </Text>
                    </View>
                    {!u.isCurrentAdmin && (
                      <TouchableOpacity
                        onPress={() => handleDeleteUser(u.id, u.name)}
                        hitSlop={8}
                      >
                        <Trash2 size={17} color={theme.danger} />
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.rolesRow}>
                    {AVAILABLE_ROLES.map((role) => {
                      const active = u.roles.includes(role);
                      return (
                        <TouchableOpacity
                          key={role}
                          onPress={() => handleToggleRole(u.id, u.roles, role)}
                          style={[
                            styles.rolePill,
                            {
                              backgroundColor: active
                                ? theme.primarySoft
                                : theme.surfaceElevated,
                              borderColor: active ? theme.primary : theme.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: active ? theme.primaryBright : theme.textMuted,
                            }}
                          >
                            {role}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {tab === 'categories' && (
          <>
            <View style={styles.createRow}>
              <TextInput
                value={newCategoryName}
                onChangeText={setNewCategoryName}
                placeholder="New category name..."
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    color: theme.text,
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={handleCreateCategory}
                disabled={creatingCat}
                style={[styles.addBtn, { backgroundColor: theme.primary }]}
              >
                <Plus size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {loadingCats ? (
              <ActivityIndicator color={theme.primary} style={{ marginTop: 24 }} />
            ) : (
              (categories ?? []).map((cat) => (
                <View
                  key={cat.id}
                  style={[
                    styles.catRow,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View>
                    <Text style={[styles.userName, { color: theme.text }]}>
                      {cat.name}
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.textMuted }}>
                      {cat.videoCount ?? 0} videos
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={async () => {
                      try {
                        await deleteCategory(cat.id).unwrap();
                        dispatch(
                          addToast({ message: 'Category deleted', type: 'info' })
                        );
                      } catch (err) {
                        dispatch(
                          addToast({
                            message: getApiErrorMessage(err, 'Delete failed'),
                            type: 'error',
                          })
                        );
                      }
                    }}
                    hitSlop={8}
                  >
                    <Trash2 size={17} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </>
        )}

        {tab === 'email' && (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Mail size={18} color={theme.primaryBright} />
              <Text style={[styles.userName, { color: theme.text }]}>
                Email Delivery Test (Gmail SMTP / Brevo)
              </Text>
            </View>
            <TextInput
              value={testEmailTo}
              onChangeText={setTestEmailTo}
              placeholder="Recipient email..."
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.input,
                {
                  color: theme.text,
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  marginTop: 10,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleSendTestEmail}
              disabled={sendingEmail}
              style={[styles.sendBtn, { backgroundColor: theme.primary }]}
            >
              {sendingEmail ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 14 }}>
                  Send Test Email
                </Text>
              )}
            </TouchableOpacity>
            {!!emailResultText && (
              <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 8 }}>
                {emailResultText}
              </Text>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  scroll: { padding: 16, gap: 12 },
  input: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    gap: 10,
  },
  userTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  userName: { fontSize: 15, fontWeight: '700' },
  rolesRow: { flexDirection: 'row', gap: 8 },
  rolePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  createRow: { flexDirection: 'row', gap: 8 },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
  },
  sendBtn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
