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
import { getApiErrorMessage } from '@/lib/errors';
import { useRegisterMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

export default function RegisterScreen() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [register, { isLoading }] = useRegisterMutation();

  const [name, setName] = useState('');
  const [userName, setUserName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleRegister = async () => {
    if (name.trim().length < 2) {
      dispatch(
        addToast({ message: 'Name must be at least 2 characters.', type: 'error' })
      );
      return;
    }
    if (userName.trim().length < 3) {
      dispatch(
        addToast({ message: 'Username must be at least 3 characters.', type: 'error' })
      );
      return;
    }
    if (!email.includes('@')) {
      dispatch(addToast({ message: 'Valid email is required.', type: 'error' }));
      return;
    }
    if (password.length < 6) {
      dispatch(
        addToast({ message: 'Password must be at least 6 characters.', type: 'error' })
      );
      return;
    }

    try {
      await register({
        name: name.trim(),
        userName: userName.trim(),
        email: email.trim(),
        password,
      }).unwrap();
      dispatch(addToast({ message: 'Account created! Welcome to VidPulse.', type: 'success' }));
      router.replace('/(tabs)' as never);
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Registration failed'),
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
        <Text style={[styles.title, { color: theme.text }]}>
          Create your VidPulse channel
        </Text>

        <View style={styles.form}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Full Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Ahmed Basal"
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

          <Text style={[styles.label, { color: theme.textSecondary }]}>Username</Text>
          <TextInput
            value={userName}
            onChangeText={setUserName}
            placeholder="ahmed_dev"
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

          <Text style={[styles.label, { color: theme.textSecondary }]}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          />

          <Text style={[styles.label, { color: theme.textSecondary }]}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="At least 6 characters"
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
            onPress={handleRegister}
            disabled={isLoading}
            style={[styles.submitBtn, { backgroundColor: theme.primary }]}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Create Account</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footerRow}>
          <Text style={{ color: theme.textMuted, fontSize: 14 }}>
            Already have an account?
          </Text>
          <TouchableOpacity onPress={() => router.replace('/(auth)/login' as never)}>
            <Text style={{ color: theme.primaryBright, fontSize: 14, fontWeight: '700' }}>
              Sign In
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 16 },
  title: { fontSize: 22, fontWeight: '800', marginTop: 8 },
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
    marginTop: 10,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  footerRow: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
});
