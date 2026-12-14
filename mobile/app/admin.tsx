import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Edit2, Mail, Plus, ShieldAlert, Trash2, X } from 'lucide-react-native';
import { ConfirmModal } from '@/components/ConfirmModal';
import { EmptyState } from '@/components/EmptyState';
import { getApiErrorMessage } from '@/lib/errors';
import {
  useCreateCategoryMutation,
  useDeleteAdminUserMutation,
  useDeleteCategoryMutation,
  useGetAdminUsersQuery,
  useGetCategoriesQuery,
  useSendAdminTestEmailMutation,
  useUpdateCategoryMutation,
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
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [testEmailTo, setTestEmailTo] = useState(user?.email ?? '');
  const [emailResultText, setEmailResultText] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'user'; id: number; label: string }
    | { kind: 'category'; id: number; label: string }
    | null
  >(null);

  const { data: users, isLoading: loadingUsers } = useGetAdminUsersQuery(
    { search: userSearch || undefined },
    { skip: !isAdmin }
  );
  const { data: categories, isLoading: loadingCats } = useGetCategoriesQuery(
    undefined,
    { skip: !isAdmin }
  );

  const [updateUserRoles] = useUpdateUserRolesMutation();
  const [deleteAdminUser, { isLoading: deletingUser }] =
    useDeleteAdminUserMutation();
  const [createCategory, { isLoading: creatingCat }] =
    useCreateCategoryMutation();
  const [updateCategory, { isLoading: updatingCat }] =
    useUpdateCategoryMutation();
  const [deleteCategory, { isLoading: deletingCat }] =
    useDeleteCategoryMutation();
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
    setPendingDelete({ kind: 'user', id, label: name });
  };

  const executePendingDelete = async () => {
    if (!pendingDelete) return;
    try {
      if (pendingDelete.kind === 'user') {
        await deleteAdminUser(pendingDelete.id).unwrap();
        dispatch(addToast({ message: 'User deleted', type: 'info' }));
      } else {
        await deleteCategory(pendingDelete.id).unwrap();
        dispatch(addToast({ message: 'Category deleted', type: 'info' }));
      }
      setPendingDelete(null);
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Delete failed'),
          type: 'error',
        })
      );
    }
  };

  const handleRenameCategory = async (id: number) => {
    const trimmed = editingCatName.trim();
    if (trimmed.length < 2) {
      dispatch(
        addToast({
          message: 'Category name must be at least 2 characters.',
          type: 'error',
        })
      );
      return;
    }
    try {
      await updateCategory({ id, name: trimmed }).unwrap();
      setEditingCatId(null);
      dispatch(addToast({ message: 'Category renamed', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Rename failed'),
          type: 'error',
        })
      );
    }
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
                      const isSelfAdmin = u.isCurrentAdmin && role === 'Admin';
                      return (
                        <TouchableOpacity
                          key={role}
                          disabled={isSelfAdmin}
                          onPress={() => handleToggleRole(u.id, u.roles, role)}
                          style={[
                            styles.rolePill,
                            {
                              backgroundColor: active
                                ? theme.primarySoft
                                : theme.surfaceElevated,
                              borderColor: active ? theme.primary : theme.border,
                              opacity: isSelfAdmin ? 0.5 : 1,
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
                  {editingCatId === cat.id ? (
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TextInput
                        value={editingCatName}
                        onChangeText={setEditingCatName}
                        style={[
                          styles.input,
                          {
                            flex: 1,
                            height: 36,
                            color: theme.text,
                            backgroundColor: theme.surfaceElevated,
                            borderColor: theme.border,
                          },
                        ]}
                      />
                      <TouchableOpacity
                        disabled={updatingCat}
                        onPress={() => handleRenameCategory(cat.id)}
                        hitSlop={8}
                      >
                        <Check size={18} color={theme.success} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setEditingCatId(null)}
                        hitSlop={8}
                      >
                        <X size={18} color={theme.textMuted} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.userName, { color: theme.text }]}>
                          {cat.name}
                        </Text>
                        <Text style={{ fontSize: 12, color: theme.textMuted }}>
                          {cat.videoCount ?? 0} videos
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                        <TouchableOpacity
                          onPress={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                          }}
                          hitSlop={8}
                        >
                          <Edit2 size={16} color={theme.textSecondary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() =>
                            setPendingDelete({
                              kind: 'category',
                              id: cat.id,
                              label: cat.name,
                            })
                          }
                          hitSlop={8}
                        >
                          <Trash2 size={17} color={theme.textMuted} />
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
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

      <ConfirmModal
        visible={!!pendingDelete}
        title={pendingDelete?.kind === 'user' ? 'Delete User' : 'Delete Category'}
        message={
          pendingDelete?.kind === 'user'
            ? `Permanently delete "${pendingDelete.label}" and all their data?`
            : `Delete category "${pendingDelete?.label ?? ''}"?`
        }
        confirmLabel="Delete"
        loading={deletingUser || deletingCat}
        onConfirm={executePendingDelete}
        onCancel={() => setPendingDelete(null)}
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
