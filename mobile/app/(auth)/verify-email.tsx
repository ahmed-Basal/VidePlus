import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, MailCheck, XCircle } from 'lucide-react-native';
import { getApiErrorMessage } from '@/lib/errors';
import { useVerifyEmailMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hydrateAuthSession } from '@/store/slices/authSlice';
import { useTheme } from '@/theme/useTheme';

export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ userId?: string; token?: string }>();
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((s) => s.auth.user);
  const [verifyEmail, { isLoading: submitting }] = useVerifyEmailMutation();

  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>(
    params.userId && params.token ? 'loading' : 'idle'
  );
  const [message, setMessage] = useState(
    params.userId && params.token
      ? 'Verifying your email...'
      : 'Enter the User ID and verification token from your email link.'
  );
  const [manualUserId, setManualUserId] = useState(
    params.userId ?? (currentUser ? String(currentUser.id) : '')
  );
  const [manualToken, setManualToken] = useState(params.token ?? '');

  const runVerify = async (uid: number, tok: string) => {
    setStatus('loading');
    setMessage('Verifying your email...');
    try {
      const res = await verifyEmail({ userId: uid, token: tok.trim() }).unwrap();
      setStatus('success');
      setMessage(res.message);
      if (currentUser) {
        void dispatch(hydrateAuthSession());
      }
    } catch (err) {
      setStatus('error');
      setMessage(getApiErrorMessage(err, 'Verification failed.'));
    }
  };

  useEffect(() => {
    const uid = Number(params.userId);
    const tok = params.token;
    if (uid > 0 && tok) {
      void runVerify(uid, tok);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.userId, params.token]);

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {status === 'loading' ? (
        <ActivityIndicator size="large" color={theme.primary} />
      ) : status === 'success' ? (
        <CheckCircle2 size={48} color={theme.success} />
      ) : status === 'error' ? (
        <XCircle size={48} color={theme.danger} />
      ) : (
        <MailCheck size={48} color={theme.primaryBright} />
      )}

      <Text style={[styles.message, { color: theme.text }]}>{message}</Text>

      {status !== 'success' && status !== 'loading' && (
        <View style={styles.form}>
          <TextInput
            value={manualUserId}
            onChangeText={setManualUserId}
            placeholder="User ID"
            placeholderTextColor={theme.textMuted}
            keyboardType="number-pad"
            style={[
              styles.input,
              {
                color: theme.text,
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}
          />
          <TextInput
            value={manualToken}
            onChangeText={setManualToken}
            placeholder="Verification token"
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
          <TouchableOpacity
            onPress={() => {
              const uid = Number(manualUserId);
              if (uid > 0 && manualToken.trim()) {
                void runVerify(uid, manualToken);
              }
            }}
            disabled={submitting || !manualToken.trim() || Number(manualUserId) <= 0}
            style={[styles.btn, { backgroundColor: theme.primary }]}
          >
            <Text style={styles.btnText}>Verify Email</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity
        onPress={() => router.replace('/(tabs)' as never)}
        style={[
          styles.btn,
          {
            backgroundColor:
              status === 'success' ? theme.primary : theme.surfaceElevated,
          },
        ]}
      >
        <Text
          style={[
            styles.btnText,
            { color: status === 'success' ? '#FFFFFF' : theme.text },
          ]}
        >
          Back to Home
        </Text>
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
  form: { width: '100%', maxWidth: 340, gap: 10 },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  btn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 4,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
