import { useCallback, useEffect, useRef, useState } from 'react';
import { GameScene } from '../components/3d/GameScene';
import { GameHud } from '../components/hud/GameHud';
import { createClassic, play, type Action } from '../utils/classicSandbox';
import { defaultSelection, loadSelection, type Selection } from '../utils/customLibrary';
import type { RoundLimit } from '../types/game';
import '../classic.css';

export function GamePage() {
  const [ready, setReady] = useState(false);
  const showBoard = useCallback(() => setReady(true), []);
  const [selection, setSelection] = useState(defaultSelection);
  const [session, setSession] = useState(0);
  const [game, setGame] = useState(() => createClassic(4, 15, loadSelection(selection)));
  const [revealing, setRevealing] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [emote, setEmote] = useState<{ id: string; icon: string } | null>(null);
  const [settings, setSettings] = useState(false);
  const moving = game.turn.phase === 'MOVING';

  useEffect(() => {
    if (!emote) return;
    const timer = setTimeout(() => setEmote(null), 2200);
    return () => clearTimeout(timer);
  }, [emote]);

  const gameRef = useRef(game);
  gameRef.current = game;
  const act = useCallback((action: Action) => {
    const prev = gameRef.current;
    const next = play(prev, action);
    if (next === prev) return;
    gameRef.current = next;
    if (action.type !== 'speed') {
      setSelected(null);
      setRevealing(next.turn.phase === 'MOVING');
    }
    setGame(next);
  }, []);

  function restart(count: number, limit: RoundLimit, selectedContent: Selection) {
    setSelection(selectedContent);
    setGame(createClassic(count, limit, loadSelection(selectedContent)));
    setSession((previous) => previous + 1);
    setSelected(null);
    setSettings(false);
    setEmote(null);
  }

  const draw = () => act({ type: 'roll' });
  return (
    <main className="classic relative isolate h-dvh overflow-hidden">
      <section className="classic-scene absolute inset-0" aria-label="กระดาน 32 ช่อง">
        <GameScene
          onReady={showBoard}
          game={game}
          revealing={revealing}
          follow={follow}
          selected={selected}
          onDraw={draw}
          onReveal={() => setRevealing(false)}
          onMoveComplete={() => act({ type: 'finish' })}
          emote={emote}
          onSelect={(tile) => {
            if (!moving) setSelected(tile.index);
          }}
        />
      </section>
      {!ready && (
        <p className="classic-message panel" role="status">
          กำลังเตรียมกระดาน 3D…
        </p>
      )}
      {ready && (
        <GameHud
          key={session}
          selection={selection}
          game={game}
          act={act}
          selected={selected}
          onSelect={setSelected}
          close={() => setSelected(null)}
          follow={follow}
          toggle={() => setFollow(!follow)}
          restart={restart}
          settings={settings}
          setSettings={setSettings}
          react={(icon) => setEmote({ id: game.currentPlayerId, icon })}
        />
      )}
    </main>
  );
}
