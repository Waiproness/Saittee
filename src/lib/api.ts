import type { Profile } from '../types/room';
import type { ClassicContent } from '../utils/customLibrary';

const SEAT_PATTERN = /^[a-zA-Z0-9_-]{1,32}$/;
function resolveSeat() {
  const fromUrl = new URLSearchParams(location.search).get('seat');
  if (fromUrl && SEAT_PATTERN.test(fromUrl)) return fromUrl;
  const key = 'saittee:tab-seat';
  let tabSeat = sessionStorage.getItem(key);
  if (!tabSeat || !SEAT_PATTERN.test(tabSeat)) {
    tabSeat = 't' + crypto.randomUUID().replaceAll('-', '').slice(0, 12);
    sessionStorage.setItem(key, tabSeat);
  }
  return tabSeat;
}
const seat = resolveSeat();
export const seatQuery = '?seat=' + encodeURIComponent(seat);
export const resumeKey = 'saittee:room:' + seat;
export function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'เชื่อมต่อไม่สำเร็จ';
}

export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  const response = await fetch('/api/' + path + seatQuery, {
    method,
    ...(body === undefined
      ? {}
      : body instanceof Blob
        ? { body }
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => null);
  if (!response?.headers.get('Content-Type')?.includes('application/json'))
    throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองอีกครั้งหรือเลือกเล่นออฟไลน์');
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      result && typeof result === 'object' && 'error' in result ? String(result.error) : 'คำขอไม่สำเร็จ',
    );
  return result as T;
}

let signingIn: Promise<Profile> | undefined;
export function ensureProfile() {
  signingIn ??= api<Profile>('auth/guest', {}).finally(() => {
    signingIn = undefined;
  });
  return signingIn;
}

export async function getSession(): Promise<Profile | null> {
  const { profile } = await api<{ profile: Profile | null }>('auth/me');
  return profile;
}

export function signUp(username: string, password: string, displayName?: string) {
  return api<Profile>('auth/signup', {
    username,
    password,
    ...(displayName?.trim() ? { display_name: displayName.trim() } : {}),
  });
}

export function signIn(username: string, password: string) {
  return api<Profile>('auth/signin', { username, password });
}

export function signInGuest(displayName?: string) {
  return api<Profile>(
    'auth/guest',
    displayName?.trim() ? { display_name: displayName.trim() } : {},
  );
}

export async function logout() {
  sessionStorage.removeItem(resumeKey);
  await api<{ ok: boolean }>('auth/logout', {});
}

export async function publishItem(
  kind: keyof ClassicContent,
  data: NonNullable<ClassicContent[keyof ClassicContent]>,
  name: string,
) {
  await ensureProfile();
  await api(kind + 's', { name, data, overwrite: true, is_public: false });
}
