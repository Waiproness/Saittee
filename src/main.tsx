import { createRoot } from 'react-dom/client';
import { useSyncExternalStore } from 'react';
import '@fontsource/kanit/500.css';
import '@fontsource/kanit/600.css';
import '@fontsource/kanit/700.css';
import '@fontsource/nunito/latin-900.css';
import './game.css';
import { applyTheme } from './utils/theme';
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
  if (page === '#lobby' || (!page && /^\/lobby\/?$/.test(location.pathname))) return <LobbyPage />;
  return page === '#studio' ? <EditorsPage /> : <GamePage />;
}

createRoot(document.getElementById('root')!).render(<App />);
