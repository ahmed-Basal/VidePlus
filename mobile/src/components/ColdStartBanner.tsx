import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppSelector } from '@/store/hooks';
import { useTheme } from '@/theme/useTheme';

export function ColdStartBanner() {
  const visible = useAppSelector((s) => s.ui.coldStartVisible);
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  return (
    <View
      style={[
        styles.banner,
        {
          top: insets.top + 4,
          backgroundColor: theme.surfaceElevated,
          borderColor: theme.warning,
        },
      ]}
    >
      <ActivityIndicator size="small" color={theme.warning} />
      <Text style={[styles.text, { color: theme.text }]}>
        Waking up VidPulse Azure server... first request may take 15–35s.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 90,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  text: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
});
