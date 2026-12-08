import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { PlaySquare, ShieldCheck, Sparkles, UserCheck, Zap } from 'lucide-react-native';
import { getApiErrorMessage } from '@/lib/errors';
import { useLoginMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

const DEMO_ACCOUNTS = [
  {
    label: 'Admin',
    subtitle: 'Full RBAC, Users, Categories & Studio',
    email: 'adminexample@gmail.com',
    password: 'password123',
    accent: '#F59E0B',
  },
  {
    label: 'Creator (User)',
    subtitle: 'Upload, Studio Analytics, Playlists & SSE',
    email: 'johan@gmail.com',
    password: 'johan123',
    accent: '#EF4444',
  },
  {
    label: 'Moderator',
    subtitle: 'Comment Moderation & Creator Studio',
    email: 'mary@gmail.com',
    password: 'Mary@123',
    accent: '#38BDF8',
  },
];

export default function LoginScreen() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useLoginMutation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [quickSigningEmail, setQuickSigningEmail] = useState<string | null>(null);

  const performLogin = async (idValue: string, passValue: string) => {
    if (!idValue.trim() || !passValue) {
      dispatch(
        addToast({
          message: 'Email/username and password are required.',
          type: 'error',
        })
      );
      return;
    }

    try {
      const res = await login({ identifier: idValue.trim(), password: passValue }).unwrap();
      dispatch(addToast({ message: `Welcome back, ${res.user.name}!`, type: 'success' }));
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)' as never);
      }
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Invalid credentials or server unreachable.'),
          type: 'error',
        })
      );
    } finally {
      setQuickSigningEmail(null);
    }
  };

  const handleQuickFill = (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setIdentifier(acc.email);
    setPassword(acc.password);
    dispatch(
      addToast({
        message: `Filled ${acc.label} credentials`,
        type: 'info',
      })
    );
  };

  const handleQuickLogin = async (acc: (typeof DEMO_ACCOUNTS)[number]) => {
    setIdentifier(acc.email);
    setPassword(acc.password);
    setQuickSigningEmail(acc.email);
    await performLogin(acc.email, acc.password);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.brandHeader}>
          <View style={[styles.logoBox, { backgroundColor: theme.primary }]}>
            <PlaySquare size={24} color="#FFFFFF" />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>
            Sign in to VidPulse
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Sync watch history, playlists, notifications, and Creator Studio.
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Email or Username
          </Text>
          <TextInput
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="johan@gmail.com"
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
            Password
          </Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={theme.textMuted}
            secureTextEntry
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          />

          <TouchableOpacity
            onPress={() => router.push('/(auth)/forgot-password' as never)}
            style={{ alignSelf: 'flex-end' }}
          >
            <Text style={{ color: theme.primaryBright, fontSize: 13, fontWeight: '600' }}>
              Forgot password?
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => performLogin(identifier, password)}
            disabled={isLoading}
            style={[styles.submitBtn, { backgroundColor: theme.primary }]}
          >
            {isLoading && !quickSigningEmail ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Sign In</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Demo Accounts: Tap card to auto-fill OR tap Quick Login */}
        <View
          style={[
            styles.demoBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.demoHeader}>
            <Sparkles size={15} color={theme.primaryBright} />
            <Text style={[styles.demoTitle, { color: theme.text }]}>
              Demo Accounts (Tap to Auto-Fill or Quick Login)
            </Text>
          </View>

          <View style={styles.demoList}>
            {DEMO_ACCOUNTS.map((acc) => {
              const Icon =
                acc.label === 'Admin'
                  ? ShieldCheck
                  : acc.label === 'Moderator'
                    ? UserCheck
                    : PlaySquare;
              const isBusy = isLoading && quickSigningEmail === acc.email;
              return (
                <View
                  key={acc.email}
                  style={[
                    styles.demoCard,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <TouchableOpacity
                    style={styles.demoCardInfo}
                    activeOpacity={0.75}
                    onPress={() => handleQuickFill(acc)}
                  >
                    <View style={styles.demoRoleRow}>
                      <Icon size={15} color={acc.accent} />
                      <Text style={[styles.demoRole, { color: acc.accent }]}>
                        {acc.label}
                      </Text>
                    </View>
                    <Text style={[styles.demoCreds, { color: theme.text }]}>
                      {acc.email}  •  {acc.password}
                    </Text>
                    <Text style={[styles.demoSub, { color: theme.textMuted }]}>
                      {acc.subtitle}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleQuickLogin(acc)}
                    disabled={isLoading}
                    style={[styles.quickLoginBtn, { backgroundColor: theme.primary }]}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Zap size={13} color="#FFFFFF" />
                        <Text style={styles.quickLoginText}>Quick Login</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.footerRow}>
          <Text style={{ color: theme.textMuted, fontSize: 14 }}>
            New to VidPulse?
          </Text>
          <TouchableOpacity
            onPress={() => router.replace('/(auth)/register' as never)}
          >
            <Text style={{ color: theme.primaryBright, fontSize: 14, fontWeight: '700' }}>
              Create Account
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 18, paddingBottom: 32 },
  brandHeader: { alignItems: 'center', marginTop: 8, gap: 8 },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  form: { gap: 10 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  submitBtn: {
    marginTop: 8,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  demoBox: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  demoHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  demoTitle: { fontSize: 13, fontWeight: '700' },
  demoList: { gap: 9 },
  demoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
    gap: 10,
  },
  demoCardInfo: { flex: 1, gap: 2 },
  demoRoleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  demoRole: { fontSize: 13, fontWeight: '800' },
  demoCreds: { fontSize: 12, fontWeight: '600' },
  demoSub: { fontSize: 11 },
  quickLoginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
  },
  quickLoginText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
});
