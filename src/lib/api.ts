import type { Profile } from '../types/room';
import type { ClassicContent } from '../utils/customLibrary';

const seat = new URLSearchParams(location.search).get('seat') || '1';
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

export async function publishItem(
  kind: keyof ClassicContent,
  data: NonNullable<ClassicContent[keyof ClassicContent]>,
  name: string,
) {
  await ensureProfile();
  await api(kind + 's', { name, data, overwrite: true, is_public: false });
}
