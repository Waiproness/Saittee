import { History } from 'lucide-react';

export function GameLog({ entries, open, toggle }: { entries: string[]; open: boolean; toggle: () => void }) {
  return (
    <>
      <button
        className="rail left-rail panel"
        aria-label="ประวัติการเล่น"
        aria-expanded={open}
        onClick={toggle}
      >
        <History />
      </button>

      {open && (
        <aside className="classic-log panel">
          <h2>ประวัติการเล่น</h2>
          {entries.length ? entries.map((line, i) => <p key={i}>{line}</p>) : 'รอการจั่วครั้งแรก'}
        </aside>
      )}
    </>
  );
}
