export interface UploadMediaOptions {
  apiBaseUrl: string;
  kind: 'video' | 'image';
  fileUri: string;
  fileName: string;
  mimeType: string;
  accessToken: string | null;
  onProgress?: (percent: number) => void;
  onUnauthorizedRefresh?: () => Promise<string | null>;
}

export function uploadMediaWithProgress({
  apiBaseUrl,
  kind,
  fileUri,
  fileName,
  mimeType,
  accessToken,
  onProgress,
  onUnauthorizedRefresh,
}: UploadMediaOptions): Promise<{ url: string }> {
  return new Promise((resolve, reject) => {
    const base = apiBaseUrl.replace(/\/$/, '');
    const url = `${base}/api/videos/upload?kind=${encodeURIComponent(kind)}`;

    const send = (token: string | null, retried: boolean) => {
      const formData = new FormData();
      formData.append('file', {
        uri: fileUri,
        name: fileName,
        type: mimeType,
      } as unknown as Blob);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
        }
      };

      xhr.onload = async () => {
        if (xhr.status === 401 && !retried && onUnauthorizedRefresh) {
          try {
            const newToken = await onUnauthorizedRefresh();
            if (newToken) {
              send(newToken, true);
              return;
            }
          } catch {
            // Fall through to error
          }
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText) as { url: string };
            resolve(parsed);
          } catch {
            reject(new Error('Invalid upload response from server.'));
          }
          return;
        }

        let message = `Upload failed (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          message = parsed?.message || parsed?.error || message;
        } catch {
          // ignore
        }
        reject(new Error(message));
      };

      xhr.onerror = () => reject(new Error('Network error while uploading file.'));
      xhr.send(formData);
    };

    send(accessToken, false);
  });
}
