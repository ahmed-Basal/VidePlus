import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MailWarning } from 'lucide-react-native';
import { getApiErrorMessage } from '@/lib/errors';
import { useResendVerificationMutation } from '@/store/api/vidpulseApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { addToast } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

export function EmailVerificationBanner() {
  const theme = useTheme();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const [resend, { isLoading }] = useResendVerificationMutation();

  if (!user || user.emailConfirmed !== false) return null;

  const handleResend = async () => {
    try {
      const res = await resend().unwrap();
      dispatch(addToast({ message: res.message, type: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: getApiErrorMessage(err, 'Failed to resend email'),
          type: 'error',
        })
      );
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: 'rgba(245, 158, 11, 0.12)',
          borderColor: 'rgba(245, 158, 11, 0.45)',
        },
      ]}
    >
      <MailWarning size={20} color={theme.warning} />
      <View style={styles.textWrap}>
        <Text style={[styles.title, { color: theme.text }]}>
          Verify your email address
        </Text>
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>
          Check {user.email} or resend the verification email.
        </Text>
      </View>
      <TouchableOpacity
        onPress={handleResend}
        disabled={isLoading}
        style={[styles.btn, { backgroundColor: theme.warning }]}
      >
        {isLoading ? (
          <ActivityIndicator size="small" color="#09090B" />
        ) : (
          <Text style={styles.btnText}>Resend</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  btn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  btnText: {
    color: '#09090B',
    fontSize: 12,
    fontWeight: '700',
  },
});
