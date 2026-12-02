import type { AuthUser } from '@/types';

export const ACCESS_TOKEN_KEY = 'gridsense_access_token';
export const USER_STORAGE_KEY = 'gridsense_user';

export function saveClientAuthSession(accessToken: string, user: AuthUser) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  const maxAge = 60 * 60 * 24; // 1 day
  document.cookie = `${ACCESS_TOKEN_KEY}=${encodeURIComponent(accessToken)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

export function clearClientAuthSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
  document.cookie = `${ACCESS_TOKEN_KEY}=; path=/; max-age=0; SameSite=Lax`;
}

export function getClientAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  const fromStorage = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (fromStorage) return fromStorage;

  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${ACCESS_TOKEN_KEY}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : null;
}

export function getStoredClientUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}
