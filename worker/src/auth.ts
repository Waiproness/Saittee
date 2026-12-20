const PBKDF2_ITERATIONS = 100_000;
const USERNAME_PATTERN = /^[^\s\p{C}]{3,24}$/u;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function derive(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derive(password, salt);
  return `pbkdf2$${toHex(salt)}$${toHex(derived)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const salt = fromHex(parts[1]!);
  const expected = fromHex(parts[2]!);
  if (!salt || !expected) return false;
  const actual = await derive(password, salt);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i]! ^ expected[i]!;
  return diff === 0;
}

export function parseUsername(value: unknown): { display: string; key: string } {
  if (typeof value !== 'string') throw new Error('กรุณากรอกชื่อผู้ใช้');
  const trimmed = value.trim();
  if (!USERNAME_PATTERN.test(trimmed)) {
    throw new Error('ชื่อผู้ใช้ต้องยาว 3–24 ตัวอักษร และห้ามมีช่องว่าง');
  }
  return { display: trimmed, key: trimmed.toLowerCase() };
}

export function parsePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 4 || value.length > 72) {
    throw new Error('รหัสผ่านต้องยาว 4–72 ตัวอักษร');
  }
  return value;
}
