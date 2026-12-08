import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { observer } from 'mobx-react-lite';
import { ListMusic } from 'lucide-react-native';
import { watchQueueStore } from '@/mobx/watchQueueStore';
import { useTheme } from '@/theme/useTheme';

export const QueueHeaderButton = observer(function QueueHeaderButton() {
  const theme = useTheme();
  const count = watchQueueStore.count;

  return (
    <TouchableOpacity
      onPress={() => watchQueueStore.openModal()}
      style={[styles.iconBtn, { backgroundColor: theme.surfaceElevated }]}
      accessibilityLabel="Open Up Next Queue"
    >
      <ListMusic size={19} color={count > 0 ? theme.primaryBright : theme.text} />
      {count > 0 && (
        <View style={[styles.badge, { backgroundColor: theme.primary }]}>
          <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});
