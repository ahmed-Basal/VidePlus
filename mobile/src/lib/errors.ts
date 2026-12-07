interface ApiErrorData {
  message?: string;
  error?: string;
  title?: string;
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (!err) return fallback;

  if (err instanceof Error) {
    return err.message || fallback;
  }

  if (typeof err === 'object') {
    const obj = err as {
      status?: unknown;
      data?: unknown;
      error?: unknown;
      message?: unknown;
    };

    if (obj.status === 'FETCH_ERROR') {
      return 'Cannot reach server. Check your internet or Backend Server URL in Library.';
    }
    if (obj.status === 'TIMEOUT_ERROR') {
      return 'Request timed out. The server may be waking up — please try again.';
    }

    if (typeof obj.data === 'string' && obj.data.trim()) {
      return obj.data;
    }
    if (obj.data && typeof obj.data === 'object') {
      const d = obj.data as ApiErrorData;
      if (typeof d.message === 'string' && d.message.trim()) return d.message;
      if (typeof d.error === 'string' && d.error.trim()) return d.error;
      if (typeof d.title === 'string' && d.title.trim()) return d.title;
    }

    if (typeof obj.error === 'string' && obj.error.trim()) {
      return obj.error;
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message;
    }
  }

  return fallback;
}
