import { createRoot } from 'react-dom/client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import '@fontsource/kanit/500.css';
import '@fontsource/kanit/600.css';
import '@fontsource/kanit/700.css';
import '@fontsource/nunito/latin-900.css';
import './game.css';
import { applyTheme } from './utils/theme';
import { errorText, getSession, logout } from './lib/api';
import type { Profile } from './types/room';
import { AuthPage } from './pages/AuthPage';
import { GamePage } from './pages/GamePage';
import { EditorsPage } from './pages/EditorsPage';
import { LobbyPage } from './pages/LobbyPage';

applyTheme();

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function App() {
  const page = useSyncExternalStore(subscribe, () => window.location.hash);
  if (page === '#game' || (!page && /^\/game\/?$/.test(window.location.pathname))) return <GamePage />;
  return <AccountApp page={page} />;
}

function AccountApp({ page }: { page: string }) {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getSession()
      .then((user) => {
        if (!cancelled) setProfile(user);
      })
      .catch((reason) => {
        if (!cancelled) {
          setAuthError(errorText(reason));
          setProfile(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      setAuthError('');
      setProfile(null);
    }
  }

  if (profile === undefined) {
    return (
      <main className="studio min-h-dvh grid place-items-center p-6">
        <p role="status">กำลังตรวจสอบสถานะผู้ใช้…</p>
      </main>
    );
  }
  if (!profile) {
    return (
      <AuthPage
        onAuth={(user) => {
          setAuthError('');
          setProfile(user);
        }}
        initialError={authError}
      />
    );
  }
  if (page === '#studio') return <EditorsPage />;
  return (
    <LobbyPage
      initialProfile={profile}
      onProfileChange={setProfile}
      onLogout={() => void handleLogout()}
    />
  );
}

createRoot(document.getElementById('root')!).render(<App />);
