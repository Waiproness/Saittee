import { useState } from 'react';
import { ArrowLeft, Layers, Map, Moon, Sun, UserRound } from 'lucide-react';
import { BoardEditor } from '../components/editor/BoardEditor';
import { DeckEditor } from '../components/editor/DeckEditor';
import { CharEditor } from '../components/editor/CharEditor';
import { useTheme } from '../utils/theme';
import '../studio.css';

const sections = [
  { id: 'board', name: 'กระดาน', Icon: Map },
  { id: 'deck', name: 'สำรับ', Icon: Layers },
  { id: 'character', name: 'ตัวละคร', Icon: UserRound },
] as const;

export function EditorsPage() {
  const [section,setSection] = useState<(typeof sections)[number]['id']>('board');
  const [theme, toggleTheme] = useTheme();
  return <main className="studio min-h-dvh">
    <div className="studio-shell mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1>Campus Go! Studio</h1>
        <nav className="flex flex-wrap gap-2">
          <button type="button" className="inline-flex items-center gap-2" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            {theme === 'dark' ? 'โทนสว่าง' : 'โทนมืด'}
          </button>
          <a className="studio-link" href="#lobby">เล่นกับเพื่อน</a>
          <a className="studio-link inline-flex items-center gap-2" href="#game"><ArrowLeft size={18} /> กลับไปเล่น</a>
        </nav>
      </header>
      <nav aria-label="เครื่องมือสร้างเกม" className="studio-nav flex flex-wrap gap-2">
        {sections.map(({ id, name, Icon }) => <button type="button" key={id} aria-pressed={section === id}
          className="flex items-center gap-2" onClick={() => setSection(id)}><Icon size={18} />{name}</button>)}
      </nav>
      <section hidden={section !== 'board'}><BoardEditor active={section === 'board'} /></section>
      <section hidden={section !== 'deck'}><DeckEditor /></section>
      <section hidden={section !== 'character'}><CharEditor active={section === 'character'} /></section>
    </div>
  </main>;
}
