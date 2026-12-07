import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, XCircle } from 'lucide-react-native';
import { getApiErrorMessage } from '@/lib/errors';
import { useVerifyEmailMutation } from '@/store/api/vidpulseApi';
import { useTheme } from '@/theme/useTheme';

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ userId?: string; token?: string }>();
  const theme = useTheme();
  const router = useRouter();
  const [verifyEmail] = useVerifyEmailMutation();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Verifying your email...');

  useEffect(() => {
    const uid = Number(params.userId);
    const tok = params.token;
    if (!uid || !tok) {
      setStatus('error');
      setMessage('Invalid or incomplete verification link.');
      return;
    }

    verifyEmail({ userId: uid, token: tok })
      .unwrap()
      .then((res) => {
        setStatus('success');
        setMessage(res.message);
      })
      .catch((err) => {
        setStatus('error');
        setMessage(getApiErrorMessage(err, 'Verification failed.'));
      });
  }, [params.userId, params.token]);

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {status === 'loading' ? (
        <ActivityIndicator size="large" color={theme.primary} />
      ) : status === 'success' ? (
        <CheckCircle2 size={48} color={theme.success} />
      ) : (
        <XCircle size={48} color={theme.danger} />
      )}
      <Text style={[styles.message, { color: theme.text }]}>{message}</Text>
      <TouchableOpacity
        onPress={() => router.replace('/(tabs)' as never)}
        style={[styles.btn, { backgroundColor: theme.primary }]}
      >
        <Text style={styles.btnText}>Back to Home</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  message: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  btn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 8,
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
