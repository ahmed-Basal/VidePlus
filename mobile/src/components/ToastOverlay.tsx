import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { removeToast, ToastItem } from '@/store/slices/uiSlice';
import { useTheme } from '@/theme/useTheme';

function ToastRow({ toast }: { toast: ToastItem }) {
  const dispatch = useAppDispatch();
  const theme = useTheme();

  useEffect(() => {
    const timer = setTimeout(() => {
      dispatch(removeToast(toast.id));
    }, 3600);
    return () => clearTimeout(timer);
  }, [toast.id, dispatch]);

  const accent =
    toast.type === 'success'
      ? theme.success
      : toast.type === 'error'
        ? theme.danger
        : theme.primaryBright;

  const Icon =
    toast.type === 'success'
      ? CheckCircle2
      : toast.type === 'error'
        ? AlertCircle
        : Info;

  return (
    <View
      style={[
        styles.toast,
        {
          backgroundColor: theme.surfaceElevated,
          borderColor: theme.border,
          borderLeftColor: accent,
        },
      ]}
    >
      <Icon size={18} color={accent} />
      <Text style={[styles.text, { color: theme.text }]} numberOfLines={2}>
        {toast.message}
      </Text>
      <TouchableOpacity
        onPress={() => dispatch(removeToast(toast.id))}
        hitSlop={8}
      >
        <X size={16} color={theme.textMuted} />
      </TouchableOpacity>
    </View>
  );
}

export function ToastOverlay() {
  const toasts = useAppSelector((s) => s.ui.toasts);
  const insets = useSafeAreaInsets();

  if (toasts.length === 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, { top: insets.top + 8 }]}
    >
      {toasts.map((t) => (
        <ToastRow key={t.id} toast={t} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 100,
    gap: 8,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderLeftWidth: 4,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  text: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
});
