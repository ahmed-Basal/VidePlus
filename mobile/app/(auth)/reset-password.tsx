import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getApiErrorMessage } from '@/lib/errors';
import { useResetPasswordMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [resetPassword, { isLoading }] = useResetPasswordMutation();

  const [email, setEmail] = useState(params.email ?? '');
  const [token, setToken] = useState(params.token ?? '');
  const [newPassword, setNewPassword] = useState('');

  const handleSubmit = async () => {
    if (!email.trim() || !token.trim() || newPassword.length < 6) {
      dispatch(
        addToast({
          message: 'Email, token, and a password of 6+ characters are required.',
          type: 'error',
        })
      );
      return;
    }
    try {
      const res = await resetPassword({
        email: email.trim(),
        token: token.trim(),
        newPassword,
      }).unwrap();
      dispatch(addToast({ message: res.message || 'Password updated!', type: 'success' }));
      router.replace('/(auth)/login' as never);
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Reset failed'),
          type: 'error',
        })
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.title, { color: theme.text }]}>Set New Password</Text>

      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Account Email"
        placeholderTextColor={theme.textMuted}
        autoCapitalize="none"
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      />
      <TextInput
        value={token}
        onChangeText={setToken}
        placeholder="Reset Token"
        placeholderTextColor={theme.textMuted}
        autoCapitalize="none"
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      />
      <TextInput
        value={newPassword}
        onChangeText={setNewPassword}
        placeholder="New Password (6+ chars)"
        placeholderTextColor={theme.textMuted}
        secureTextEntry
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      />

      <TouchableOpacity
        onPress={handleSubmit}
        disabled={isLoading}
        style={[styles.btn, { backgroundColor: theme.primary }]}
      >
        {isLoading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.btnText}>Update Password</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 12 },
  title: { fontSize: 22, fontWeight: '800', marginTop: 8 },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  btn: {
    marginTop: 6,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
