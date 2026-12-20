import { useState } from 'react';
import { LogIn, Moon, Sun, UserPlus, UserRound } from 'lucide-react';
import { Field } from '../components/editor/EditorControls';
import { errorText, signIn, signInGuest, signUp } from '../lib/api';
import type { Profile } from '../types/room';
import { useTheme } from '../utils/theme';
import '../studio.css';
import '../online.css';

interface Props {
  onAuth: (profile: Profile) => void;
  initialError?: string;
}

export function AuthPage({ onAuth, initialError = '' }: Props) {
  const [theme, toggleTheme] = useTheme();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [guestName, setGuestName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (mode === 'signup' && password !== confirm) {
      setError('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    setBusy(true);
    try {
      const profile =
        mode === 'signin'
          ? await signIn(username, password)
          : await signUp(username, password, displayName);
      onAuth(profile);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }

  async function handleGuest() {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const profile = await signInGuest(guestName);
      onAuth(profile);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="studio min-h-dvh grid place-items-center p-4">
      <div className="w-full max-w-md grid gap-4">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1>Campus Go!</h1>
            <p className="text-sm opacity-80">เข้าสู่ระบบ สมัครสมาชิก หรือเล่นแบบ Guest</p>
          </div>
          <button type="button" className="inline-flex items-center gap-2" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            {theme === 'dark' ? 'โทนสว่าง' : 'โทนมืด'}
          </button>
        </header>

        <section className="studio-pane grid gap-4">
          <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="รูปแบบการเข้าสู่ระบบ">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              aria-pressed={mode === 'signin'}
              className="inline-flex items-center justify-center gap-2"
              onClick={() => {
                setMode('signin');
                setError('');
              }}
            >
              <LogIn size={18} /> เข้าสู่ระบบ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              aria-pressed={mode === 'signup'}
              className="inline-flex items-center justify-center gap-2"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
            >
              <UserPlus size={18} /> สมัครสมาชิก
            </button>
          </div>

          {error && (
            <p role="alert" className="studio-warning m-0">
              {error}
            </p>
          )}

          <form className="grid gap-3" onSubmit={handleSubmit}>
            <Field name="ชื่อผู้ใช้ (Username)">
              <input
                required
                minLength={3}
                maxLength={24}
                autoComplete="username"
                placeholder="3–24 ตัวอักษร ไม่มีเว้นวรรค"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </Field>
            {mode === 'signup' && (
              <Field name="ชื่อในเกม (ไม่บังคับ)">
                <input
                  maxLength={32}
                  placeholder="เว้นว่างเพื่อใช้ชื่อผู้ใช้"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </Field>
            )}
            <Field name="รหัสผ่าน">
              <input
                type="password"
                required
                minLength={4}
                maxLength={72}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                placeholder="อย่างน้อย 4 ตัวอักษร"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {mode === 'signup' && (
              <Field name="ยืนยันรหัสผ่าน">
                <input
                  type="password"
                  required
                  minLength={4}
                  maxLength={72}
                  autoComplete="new-password"
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </Field>
            )}
            <button type="submit" className="studio-primary mt-1" disabled={busy}>
              {busy
                ? 'กำลังดำเนินการ…'
                : mode === 'signin'
                  ? 'เข้าสู่ระบบ'
                  : 'สมัครสมาชิกและเข้าเล่น'}
            </button>
          </form>

          <div className="flex items-center gap-3 text-sm opacity-75">
            <hr className="flex-1 border-current opacity-30" />
            <span>หรือ</span>
            <hr className="flex-1 border-current opacity-30" />
          </div>

          <div className="grid gap-3">
            <Field name="ชื่อเล่นสำหรับ Guest (ไม่บังคับ)">
              <input
                maxLength={32}
                placeholder="เว้นว่างเพื่อสุ่มชื่อให้อัตโนมัติ"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
              />
            </Field>
            <button
              type="button"
              disabled={busy}
              className="inline-flex items-center justify-center gap-2"
              onClick={() => void handleGuest()}
            >
              <UserRound size={18} /> เข้าเล่นแบบ Guest (ไม่ต้องใส่รหัส)
            </button>
            <a className="studio-link text-center" href="#game">เล่นออฟไลน์</a>
          </div>
        </section>
      </div>
    </main>
  );
}
