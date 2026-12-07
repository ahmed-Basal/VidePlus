import React, { useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getApiErrorMessage } from '@/lib/errors';
import { useForgotPasswordMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

export default function ForgotPasswordScreen() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();

  const [email, setEmail] = useState('');
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!email.trim()) return;
    try {
      const res = await forgotPassword({ email: email.trim() }).unwrap();
      setSentMessage(res.message);
      dispatch(addToast({ message: 'Reset instructions sent!', type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Request failed'),
          type: 'error',
        })
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Text style={[styles.title, { color: theme.text }]}>Reset your password</Text>
      <Text style={[styles.sub, { color: theme.textMuted }]}>
        Enter your account email and we will send a password reset link &amp; token.
      </Text>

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

      <TouchableOpacity
        onPress={handleSubmit}
        disabled={isLoading}
        style={[styles.btn, { backgroundColor: theme.primary }]}
      >
        {isLoading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.btnText}>Send Reset Email</Text>
        )}
      </TouchableOpacity>

      {!!sentMessage && (
        <Text style={{ color: theme.success, fontSize: 13 }}>{sentMessage}</Text>
      )}

      <TouchableOpacity
        onPress={() => router.push('/(auth)/reset-password' as never)}
        style={{ marginTop: 8 }}
      >
        <Text style={{ color: theme.primaryBright, fontSize: 14, fontWeight: '600' }}>
          Already have a reset token? Enter it here
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 14 },
  title: { fontSize: 22, fontWeight: '800', marginTop: 8 },
  sub: { fontSize: 13, lineHeight: 19 },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  btn: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
