import { getApiErrorMessage } from '@/lib/errors';
import {
  formatDuration,
  formatRelativeDate,
  formatViews,
  isYouTubeUrl,
  normalizeMobileRoute,
  resolveMediaUrl,
} from '@/lib/format';

describe('format utilities', () => {
  it('resolves relative and absolute media URLs', () => {
    expect(resolveMediaUrl('/uploads/a.mp4', 'https://api.example.com/')).toBe(
      'https://api.example.com/uploads/a.mp4'
    );
    expect(resolveMediaUrl('https://cdn.example.com/v.mp4', 'https://api.example.com')).toBe(
      'https://cdn.example.com/v.mp4'
    );
    expect(resolveMediaUrl(null, 'https://api.example.com')).toBe('');
  });

  it('normalizes web notification routes to Expo Router paths', () => {
    expect(normalizeMobileRoute('/watch/123')).toBe('/watch/123');
    expect(normalizeMobileRoute('/watch?id=45')).toBe('/watch/45');
    expect(normalizeMobileRoute('/channel/7')).toBe('/channel/7');
    expect(normalizeMobileRoute('/channel?id=12')).toBe('/channel/12');
    expect(normalizeMobileRoute('/@johan_creator')).toBe('/channel/%40johan_creator');
    expect(normalizeMobileRoute('/settings')).toBe('/settings');
    expect(normalizeMobileRoute('/studio')).toBe('/(tabs)/studio');
    expect(normalizeMobileRoute('/studio/edit/9')).toBe('/studio/edit/9');
    expect(normalizeMobileRoute(null)).toBe('/(tabs)');
  });

  it('formats views, durations, relative dates, and YouTube URLs', () => {
    expect(formatViews(420)).toBe('420');
    expect(formatViews(2500)).toBe('2.5K');
    expect(formatViews(1_500_000)).toBe('1.5M');

    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');

    const now = new Date('2026-12-07T12:00:00Z').getTime();
    expect(formatRelativeDate('2026-12-07T11:55:00Z', now)).toBe('5m ago');
    expect(formatRelativeDate('2026-12-07T10:00:00Z', now)).toBe('2h ago');

    expect(isYouTubeUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(true);
    expect(isYouTubeUrl('https://blob.core.windows.net/v.mp4')).toBe(false);
  });

  it('extracts API error messages from RTK Query and Error objects', () => {
    expect(
      getApiErrorMessage(
        { status: 400, data: { message: 'Title must be 3-150 chars.' } },
        'Fallback'
      )
    ).toBe('Title must be 3-150 chars.');
    expect(getApiErrorMessage({ status: 'FETCH_ERROR', error: 'TypeError' }, 'Fallback')).toContain(
      'Cannot reach server'
    );
    expect(getApiErrorMessage(new Error('Upload aborted'), 'Fallback')).toBe('Upload aborted');
    expect(getApiErrorMessage(null, 'Fallback')).toBe('Fallback');
  });
});
