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
import { PlaySquare } from 'lucide-react-native';
import { getApiErrorMessage } from '@/lib/errors';
import { useLoginMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'adminexample@gmail.com', password: 'password123' },
  { label: 'Creator', email: 'johan@gmail.com', password: 'johan123' },
  { label: 'Moderator', email: 'mary@gmail.com', password: 'Mary@123' },
];

export default function LoginScreen() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useLoginMutation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async () => {
    if (!identifier.trim() || !password) {
      dispatch(
        addToast({
          message: 'Email/username and password are required.',
          type: 'error',
        })
      );
      return;
    }

    try {
      await login({ identifier: identifier.trim(), password }).unwrap();
      dispatch(addToast({ message: 'Signed in!', type: 'success' }));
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
    }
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
            onPress={handleLogin}
            disabled={isLoading}
            style={[styles.submitBtn, { backgroundColor: theme.primary }]}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Sign In</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Quick-Fill Demo Accounts */}
        <View
          style={[
            styles.demoBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.demoTitle, { color: theme.textSecondary }]}>
            Quick-Fill Demo Accounts
          </Text>
          <View style={styles.demoRow}>
            {DEMO_ACCOUNTS.map((acc) => (
              <TouchableOpacity
                key={acc.label}
                onPress={() => {
                  setIdentifier(acc.email);
                  setPassword(acc.password);
                }}
                style={[
                  styles.demoChip,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                  {acc.label}
                </Text>
              </TouchableOpacity>
            ))}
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
  scroll: { padding: 20, gap: 20 },
  brandHeader: { alignItems: 'center', marginTop: 12, gap: 8 },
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
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  demoTitle: { fontSize: 13, fontWeight: '700' },
  demoRow: { flexDirection: 'row', gap: 8 },
  demoChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
});
