import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'vidpulse_access_token';
const REFRESH_TOKEN_KEY = 'vidpulse_refresh_token';

function isBrowserWeb(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.document !== 'undefined' &&
    typeof window.sessionStorage !== 'undefined'
  );
}

async function safeGet(key: string): Promise<string | null> {
  if (isBrowserWeb()) {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function safeSet(key: string, value: string): Promise<void> {
  if (isBrowserWeb()) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      // Ignore storage restrictions
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Fallback ignored when SecureStore is unavailable (e.g., Jest env)
  }
}

async function safeDelete(key: string): Promise<void> {
  if (isBrowserWeb()) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore
  }
}

export async function getStoredTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const [accessToken, refreshToken] = await Promise.all([
    safeGet(ACCESS_TOKEN_KEY),
    safeGet(REFRESH_TOKEN_KEY),
  ]);
  return { accessToken, refreshToken };
}

export async function saveStoredTokens(
  accessToken: string,
  refreshToken: string
): Promise<void> {
  await Promise.all([
    safeSet(ACCESS_TOKEN_KEY, accessToken),
    safeSet(REFRESH_TOKEN_KEY, refreshToken),
  ]);
}

export async function clearStoredTokens(): Promise<void> {
  await Promise.all([
    safeDelete(ACCESS_TOKEN_KEY),
    safeDelete(REFRESH_TOKEN_KEY),
  ]);
}
