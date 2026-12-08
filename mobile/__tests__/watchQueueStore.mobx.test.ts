import { autorun } from 'mobx';
import { WatchQueueStore, QueuedVideoItem } from '@/mobx/watchQueueStore';

const makeVideo = (id: number): QueuedVideoItem => ({
  id,
  title: `Video ${id}`,
  thumbnailUrl: `/thumb-${id}.jpg`,
  channelId: 1,
  channelName: 'VidPulse Official',
});

describe('MobX WatchQueueStore', () => {
  it('enqueues unique videos, computes reactive counts & next/prev, and triggers autorun', () => {
    const queue = new WatchQueueStore();
    const observedCounts: number[] = [];
    const dispose = autorun(() => {
      observedCounts.push(queue.count);
    });

    expect(queue.isEmpty).toBe(true);
    expect(queue.currentItem).toBeNull();

    expect(queue.enqueue(makeVideo(1))).toBe(true);
    expect(queue.enqueue(makeVideo(1))).toBe(false); // duplicate rejected
    expect(queue.enqueue(makeVideo(2))).toBe(true);
    expect(queue.enqueue(makeVideo(3))).toBe(true);

    expect(queue.count).toBe(3);
    expect(queue.currentItem?.id).toBe(1);
    expect(queue.nextItem?.id).toBe(2);
    expect(queue.hasNext).toBe(true);
    expect(queue.hasPrevious).toBe(false);

    const next = queue.playNext();
    expect(next?.id).toBe(2);
    expect(queue.hasPrevious).toBe(true);

    const prev = queue.playPrevious();
    expect(prev?.id).toBe(1);

    dispose();
    expect(observedCounts).toEqual([0, 1, 2, 3]);
  });

  it('reorders items, removes active items cleanly, and clears queue', () => {
    const queue = new WatchQueueStore();
    queue.enqueue(makeVideo(10));
    queue.enqueue(makeVideo(20));
    queue.enqueue(makeVideo(30));

    queue.moveUp(2);
    expect(queue.items.map((v) => v.id)).toEqual([10, 30, 20]);

    queue.moveDown(0);
    expect(queue.items.map((v) => v.id)).toEqual([30, 10, 20]);
    expect(queue.currentItem?.id).toBe(10);

    queue.remove(10);
    expect(queue.items.map((v) => v.id)).toEqual([30, 20]);
    expect(queue.currentIndex).toBe(1);

    queue.clear();
    expect(queue.isEmpty).toBe(true);
    expect(queue.currentIndex).toBe(-1);
  });
});
