export const DEFAULT_API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || 'https://vidpulse-ahmed.azurewebsites.net'
).replace(/\/$/, '');

export const WEB_APP_BASE_URL = 'https://vidpulse-web-ahmed.azurewebsites.net';

export function resolveMediaUrl(url: string | null | undefined, apiBaseUrl: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const base = (apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/$/, '');
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base}${normalized}`;
}

export function isYouTubeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /(?:youtube\.com|youtu\.be)/i.test(url);
}

export function normalizeMobileRoute(targetUrl: string | null | undefined): string {
  if (!targetUrl) return '/(tabs)';
  const clean = targetUrl.trim();
  const watchMatch = clean.match(/^\/watch(?:\/(\d+)|\?id=(\d+))/i);
  if (watchMatch) {
    const id = watchMatch[1] || watchMatch[2];
    return `/watch/${id}`;
  }
  const editMatch = clean.match(/^\/studio\/edit(?:\/(\d+)|\?id=(\d+))/i);
  if (editMatch) {
    const id = editMatch[1] || editMatch[2];
    return `/studio/edit/${id}`;
  }
  const channelMatch = clean.match(/^\/channel(?:\/([^/?#]+)|\?(?:id|handle)=([^&#]+))/i);
  if (channelMatch) {
    const target = decodeURIComponent(channelMatch[1] || channelMatch[2]);
    return `/channel/${encodeURIComponent(target)}`;
  }
  const handleMatch = clean.match(/^\/(@[a-z0-9][a-z0-9._-]{2,29})$/i);
  if (handleMatch) {
    return `/channel/${encodeURIComponent(handleMatch[1])}`;
  }
  if (clean.startsWith('/settings')) return '/settings';
  if (clean.startsWith('/studio/upload')) return '/studio/upload';
  if (clean.startsWith('/studio')) return '/(tabs)/studio';
  if (clean.startsWith('/subscriptions')) return '/(tabs)/subscriptions';
  if (clean.startsWith('/history')) return '/history';
  if (clean.startsWith('/playlists')) return '/(tabs)/library';
  if (clean.startsWith('/admin')) return '/admin';
  return '/(tabs)';
}

export function formatViews(views: number): string {
  if (!Number.isFinite(views) || views < 0) return '0';
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
  return `${Math.floor(views)}`;
}

export function formatRelativeDate(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diff = Math.max(0, nowMs - ts);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${mins}:${pad(secs)}`;
}
