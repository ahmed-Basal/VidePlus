import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

export function VideoFeedSkeleton({ count = 4 }: { count?: number }) {
  const theme = useTheme();
  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, idx) => (
        <View key={idx} style={styles.card}>
          <View
            style={[styles.thumb, { backgroundColor: theme.surfaceElevated }]}
          />
          <View style={styles.row}>
            <View
              style={[styles.avatar, { backgroundColor: theme.surfaceElevated }]}
            />
            <View style={styles.lines}>
              <View
                style={[styles.lineLg, { backgroundColor: theme.surfaceElevated }]}
              />
              <View
                style={[styles.lineSm, { backgroundColor: theme.surfaceElevated }]}
              />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 18,
  },
  card: {
    gap: 10,
  },
  thumb: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  lines: {
    flex: 1,
    gap: 6,
  },
  lineLg: {
    height: 14,
    borderRadius: 6,
    width: '82%',
  },
  lineSm: {
    height: 11,
    borderRadius: 6,
    width: '48%',
  },
});
