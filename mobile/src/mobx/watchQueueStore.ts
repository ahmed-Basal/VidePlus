import { makeAutoObservable } from 'mobx';

export interface QueuedVideoItem {
  id: number;
  title: string;
  thumbnailUrl: string;
  channelId: number;
  channelName: string;
}

/**
 * MobX reactive domain store for the "Up Next" Watch Queue.
 * Complements Redux Toolkit + RTK Query (which own global auth, player, notifications, UI, and API cache)
 * by providing fine-grained observable queue operations and derived computed selectors.
 */
export class WatchQueueStore {
  items: QueuedVideoItem[] = [];
  currentIndex: number = -1;
  isModalOpen: boolean = false;

  constructor() {
    makeAutoObservable(this);
  }

  get count(): number {
    return this.items.length;
  }

  get isEmpty(): boolean {
    return this.items.length === 0;
  }

  get currentItem(): QueuedVideoItem | null {
    if (this.currentIndex < 0 || this.currentIndex >= this.items.length) {
      return null;
    }
    return this.items[this.currentIndex];
  }

  get nextItem(): QueuedVideoItem | null {
    const idx = this.currentIndex + 1;
    if (idx < 0 || idx >= this.items.length) return null;
    return this.items[idx];
  }

  get hasNext(): boolean {
    return this.currentIndex + 1 < this.items.length;
  }

  get hasPrevious(): boolean {
    return this.currentIndex > 0;
  }

  isInQueue(videoId: number): boolean {
    return this.items.some((v) => v.id === videoId);
  }

  enqueue(video: QueuedVideoItem): boolean {
    if (this.isInQueue(video.id)) return false;
    this.items.push(video);
    if (this.currentIndex === -1) {
      this.currentIndex = 0;
    }
    return true;
  }

  setCurrentVideo(video: QueuedVideoItem): void {
    const existingIdx = this.items.findIndex((v) => v.id === video.id);
    if (existingIdx >= 0) {
      this.currentIndex = existingIdx;
    }
  }

  remove(videoId: number): void {
    const idx = this.items.findIndex((v) => v.id === videoId);
    if (idx === -1) return;
    this.items.splice(idx, 1);
    if (this.items.length === 0) {
      this.currentIndex = -1;
    } else if (idx < this.currentIndex) {
      this.currentIndex -= 1;
    } else if (this.currentIndex >= this.items.length) {
      this.currentIndex = this.items.length - 1;
    }
  }

  moveUp(index: number): void {
    if (index <= 0 || index >= this.items.length) return;
    const [moved] = this.items.splice(index, 1);
    this.items.splice(index - 1, 0, moved);
    if (this.currentIndex === index) {
      this.currentIndex = index - 1;
    } else if (this.currentIndex === index - 1) {
      this.currentIndex = index;
    }
  }

  moveDown(index: number): void {
    if (index < 0 || index >= this.items.length - 1) return;
    const [moved] = this.items.splice(index, 1);
    this.items.splice(index + 1, 0, moved);
    if (this.currentIndex === index) {
      this.currentIndex = index + 1;
    } else if (this.currentIndex === index + 1) {
      this.currentIndex = index;
    }
  }

  playNext(): QueuedVideoItem | null {
    if (!this.hasNext) return null;
    this.currentIndex += 1;
    return this.currentItem;
  }

  playPrevious(): QueuedVideoItem | null {
    if (!this.hasPrevious) return null;
    this.currentIndex -= 1;
    return this.currentItem;
  }

  selectIndex(index: number): QueuedVideoItem | null {
    if (index < 0 || index >= this.items.length) return null;
    this.currentIndex = index;
    return this.currentItem;
  }

  clear(): void {
    this.items = [];
    this.currentIndex = -1;
  }

  openModal(): void {
    this.isModalOpen = true;
  }

  closeModal(): void {
    this.isModalOpen = false;
  }
}

export const watchQueueStore = new WatchQueueStore();
