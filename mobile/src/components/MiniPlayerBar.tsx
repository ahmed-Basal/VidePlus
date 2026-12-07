import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { usePathname, useRouter } from 'expo-router';
import { Pause, Play, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveMediaUrl } from '@/lib/format';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  closePlayer,
  expandPlayer,
  togglePlaying,
} from '@/store/slices/playerSlice';
import { useTheme } from '@/theme/useTheme';

export function MiniPlayerBar() {
  const theme = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();

  const player = useAppSelector((s) => s.player);
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);

  const isOnWatchRoute = pathname.startsWith('/watch');
  if (player.mode !== 'mini' || !player.activeVideo || isOnWatchRoute) {
    return null;
  }

  const isTabRoute =
    pathname === '/' ||
    pathname.startsWith('/subscriptions') ||
    pathname.startsWith('/studio') ||
    pathname.startsWith('/library');

  const bottomOffset = isTabRoute ? 62 + insets.bottom : Math.max(12, insets.bottom + 8);
  const progressPct =
    player.duration > 0
      ? Math.min(100, Math.max(0, (player.currentTime / player.duration) * 100))
      : 0;

  const handleExpand = () => {
    if (!player.activeVideo) return;
    dispatch(expandPlayer());
    router.push(`/watch/${player.activeVideo.id}` as never);
  };

  return (
    <View
      style={[
        styles.wrapper,
        {
          bottom: bottomOffset,
          backgroundColor: theme.surfaceElevated,
          borderColor: theme.border,
        },
      ]}
    >
      <View style={[styles.progressTrack, { backgroundColor: theme.surfaceMuted }]}>
        <View
          style={[
            styles.progressFill,
            { width: `${progressPct}%`, backgroundColor: theme.primary },
          ]}
        />
      </View>

      <TouchableOpacity
        style={styles.content}
        activeOpacity={0.85}
        onPress={handleExpand}
      >
        <Image
          source={{
            uri: resolveMediaUrl(player.activeVideo.thumbnailUrl, apiBaseUrl),
          }}
          style={styles.thumb}
          contentFit="cover"
        />
        <View style={styles.meta}>
          <Text
            style={[styles.title, { color: theme.text }]}
            numberOfLines={1}
          >
            {player.activeVideo.title}
          </Text>
          <Text
            style={[styles.channel, { color: theme.textMuted }]}
            numberOfLines={1}
          >
            {player.activeVideo.channelName}
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.actions}>
        {!player.isYouTube && (
          <TouchableOpacity
            onPress={() => dispatch(togglePlaying())}
            style={styles.iconBtn}
            accessibilityLabel={player.isPlaying ? 'Pause' : 'Play'}
          >
            {player.isPlaying ? (
              <Pause size={20} color={theme.text} />
            ) : (
              <Play size={20} color={theme.text} />
            )}
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => dispatch(closePlayer())}
          style={styles.iconBtn}
          accessibilityLabel="Close mini player"
        >
          <X size={20} color={theme.textMuted} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 10,
    right: 10,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 50,
  },
  progressTrack: {
    height: 2,
    width: '100%',
  },
  progressFill: {
    height: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    paddingRight: 92,
  },
  thumb: {
    width: 68,
    height: 40,
    borderRadius: 6,
    backgroundColor: '#18181B',
  },
  meta: {
    flex: 1,
    marginLeft: 10,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
  },
  channel: {
    fontSize: 11,
    marginTop: 2,
  },
  actions: {
    position: 'absolute',
    right: 6,
    top: 2,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    padding: 8,
  },
});
