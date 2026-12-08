import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { observer } from 'mobx-react-lite';
import {
  ArrowDown,
  ArrowUp,
  ListMusic,
  Play,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react-native';
import { resolveMediaUrl } from '@/lib/format';
import { watchQueueStore } from '@/mobx/watchQueueStore';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { startVideo } from '@/store/slices/playerSlice';
import { useTheme } from '@/theme/useTheme';

export const QueueModal = observer(function QueueModal() {
  const theme = useTheme();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const apiBaseUrl = useAppSelector((s) => s.ui.apiBaseUrl);

  const launchVideo = (index: number) => {
    const picked = watchQueueStore.selectIndex(index);
    if (!picked) return;
    watchQueueStore.closeModal();
    dispatch(startVideo({ video: picked }));
    router.push(`/watch/${picked.id}` as never);
  };

  const handlePlayNext = () => {
    const next = watchQueueStore.playNext();
    if (!next) return;
    watchQueueStore.closeModal();
    dispatch(startVideo({ video: next }));
    router.push(`/watch/${next.id}` as never);
  };

  return (
    <Modal
      visible={watchQueueStore.isModalOpen}
      transparent
      animationType="slide"
      onRequestClose={() => watchQueueStore.closeModal()}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.overlay }]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <ListMusic size={19} color={theme.primaryBright} />
              <Text style={[styles.title, { color: theme.text }]}>
                Up Next Queue ({watchQueueStore.count})
              </Text>
              <View style={[styles.mobxPill, { backgroundColor: theme.primarySoft }]}>
                <Text style={[styles.mobxText, { color: theme.primaryBright }]}>
                  MobX
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => watchQueueStore.closeModal()}
              hitSlop={8}
            >
              <X size={21} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          {watchQueueStore.isEmpty ? (
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                Your Up Next queue is empty
              </Text>
              <Text style={[styles.emptySub, { color: theme.textMuted }]}>
                Tap &quot;+ Queue&quot; on any video card or Watch screen to line up videos.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.controlsRow}>
                <TouchableOpacity
                  onPress={handlePlayNext}
                  disabled={!watchQueueStore.hasNext}
                  style={[
                    styles.ctrlBtn,
                    {
                      backgroundColor: watchQueueStore.hasNext
                        ? theme.primary
                        : theme.surfaceElevated,
                    },
                  ]}
                >
                  <SkipForward
                    size={15}
                    color={watchQueueStore.hasNext ? '#FFFFFF' : theme.textMuted}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: watchQueueStore.hasNext ? '#FFFFFF' : theme.textMuted,
                    }}
                  >
                    Play Next
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => watchQueueStore.clear()}
                  style={[
                    styles.ctrlBtn,
                    { backgroundColor: theme.surfaceElevated },
                  ]}
                >
                  <Trash2 size={14} color={theme.danger} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.danger }}>
                    Clear Queue
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.list}>
                {watchQueueStore.items.map((item, idx) => {
                  const isCurrent = idx === watchQueueStore.currentIndex;
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.row,
                        {
                          borderColor: isCurrent ? theme.primary : theme.border,
                          backgroundColor: isCurrent
                            ? theme.primarySoft
                            : theme.surfaceElevated,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.rowMain}
                        onPress={() => launchVideo(idx)}
                      >
                        <Image
                          source={{
                            uri: resolveMediaUrl(item.thumbnailUrl, apiBaseUrl),
                          }}
                          style={styles.thumb}
                          contentFit="cover"
                        />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.itemTitle, { color: theme.text }]}
                            numberOfLines={1}
                          >
                            {item.title}
                          </Text>
                          <Text
                            style={[styles.itemSub, { color: theme.textMuted }]}
                            numberOfLines={1}
                          >
                            {isCurrent ? 'Current • ' : ''}
                            {item.channelName}
                          </Text>
                        </View>
                        <Play size={15} color={theme.primaryBright} />
                      </TouchableOpacity>

                      <View style={styles.rowActions}>
                        <TouchableOpacity
                          onPress={() => watchQueueStore.moveUp(idx)}
                          disabled={idx === 0}
                          style={styles.miniBtn}
                        >
                          <ArrowUp
                            size={15}
                            color={idx === 0 ? theme.border : theme.textMuted}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => watchQueueStore.moveDown(idx)}
                          disabled={idx === watchQueueStore.items.length - 1}
                          style={styles.miniBtn}
                        >
                          <ArrowDown
                            size={15}
                            color={
                              idx === watchQueueStore.items.length - 1
                                ? theme.border
                                : theme.textMuted
                            }
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => watchQueueStore.remove(item.id)}
                          style={styles.miniBtn}
                        >
                          <X size={15} color={theme.danger} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    padding: 16,
    maxHeight: '76%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16, fontWeight: '800' },
  mobxPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  mobxText: { fontSize: 10, fontWeight: '800' },
  emptyBox: { paddingVertical: 28, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  controlsRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  list: { maxHeight: 330 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
    gap: 8,
  },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  thumb: { width: 56, height: 34, borderRadius: 6, backgroundColor: '#18181B' },
  itemTitle: { fontSize: 13, fontWeight: '600' },
  itemSub: { fontSize: 11, marginTop: 1 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  miniBtn: { padding: 4 },
});
