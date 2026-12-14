import { uploadMediaWithProgress } from '../src/lib/uploadMedia';

jest.mock('react-native', () => ({
  Platform: { OS: 'web' },
}));

describe('uploadMediaWithProgress (Expo Web Blob upload)', () => {
  const originalFetch = globalThis.fetch;
  const originalXhr = globalThis.XMLHttpRequest;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    globalThis.XMLHttpRequest = originalXhr;
  });

  it('fetches blob URI on web and appends a real Blob with filename to FormData', async () => {
    const fakeBlob = new Blob(['fake-image-bytes'], { type: 'image/png' });
    globalThis.fetch = jest.fn().mockResolvedValue({
      blob: async () => fakeBlob,
    } as Response);

    let capturedFormData: FormData | null = null;
    let capturedAuthHeader: string | null = null;

    class MockXHR {
      status = 200;
      responseText = JSON.stringify({ url: '/uploads/thumbnails/abc.png' });
      upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      open() {}
      setRequestHeader(name: string, value: string) {
        if (name === 'Authorization') capturedAuthHeader = value;
      }
      send(body: FormData) {
        capturedFormData = body;
        this.upload.onprogress?.({ lengthComputable: true, loaded: 10, total: 10 });
        this.onload?.();
      }
    }

    globalThis.XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;

    const progressValues: number[] = [];
    const result = await uploadMediaWithProgress({
      apiBaseUrl: 'http://localhost:5000',
      kind: 'image',
      fileUri: 'blob:http://localhost/1234',
      fileName: 'thumb.png',
      mimeType: 'image/png',
      accessToken: 'jwt-token-123',
      onProgress: (p) => progressValues.push(p),
    });

    expect(result.url).toBe('/uploads/thumbnails/abc.png');
    expect(capturedAuthHeader).toBe('Bearer jwt-token-123');
    expect(progressValues).toContain(100);
    expect(capturedFormData).not.toBeNull();
    const appended = capturedFormData!.get('file');
    expect(appended).toBeInstanceOf(Blob);
  });
});
