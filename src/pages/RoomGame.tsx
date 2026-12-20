import { useEffect, useState } from 'react';
import { GameScene } from '../components/3d/GameScene';
import { Camera, Gauge, Moon, Sun, Timer, Volume2, VolumeX } from 'lucide-react';
import { CenterBoardHUD } from '../components/hud/CenterBoardHUD';
import { EmoteBar } from '../components/hud/EmoteBar';
import { GAME_SPEEDS, type DiceParity, type Direction } from '../utils/classicSandbox';
import { PlayerPanel } from '../components/hud/PlayerPanel';
import { GameLog } from '../components/hud/GameLog';
import { CardOverlay } from '../components/hud/CardOverlay';
import { LandedTileCard, TileDetailCard } from '../components/hud/LandedTileCard';
import { DebtModal } from '../components/hud/DebtModal';
import { EventFeed, TurnChoicePanel } from '../components/hud/TurnActions';
import type { GameSpeed } from '../types/game';
import type { Room, SendAction } from '../types/room';
import { isMuted, toggleMute } from '../utils/sfx';
import { useTheme } from '../utils/theme';

interface Props {
  room: Room;
  userId: string;
  online: string[];
  seconds: number;
  pending: boolean;
  send: SendAction;
  emote: { id: string; icon: string } | null;
  react: (icon: string) => void;
}

export function RoomGame({ room, userId, online, seconds, pending, send, emote, react }: Props) {
  const game = room.game_state;
  const { turn, turnNumber } = game;
  const [revealed, setRevealed] = useState(0);
  const [landedTurn, setLandedTurn] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [muted, setMuted] = useState(isMuted);
  const [theme, toggleTheme] = useTheme();
  const isHost = userId === room.host_id;
  const speed: GameSpeed = game.speed ?? 1;
  const nextSpeed = GAME_SPEEDS[(GAME_SPEEDS.indexOf(speed) + 1) % GAME_SPEEDS.length]!;
  const active = game.players.find((p) => p.id === game.currentPlayerId)!;
  const mine = active.id === userId;
  const waiting = turn.phase === 'WAITING_DRAW';
  const [panel, setPanel] = useState<'log' | 'emote' | null>(null);

  useEffect(() => {
    if (mine && turn.phase === 'MOVING' && !turn.auto && landedTurn === turnNumber && !pending) {
      void send('land');
    }
  }, [mine, turn, turnNumber, landedTurn, pending, send]);

  const draw = (direction?: Direction) => {
    if (waiting && mine && !pending) {
      setSelected(null);
      void send('draw', direction ? { direction } : {});
    }
  };
  const roll = (parity?: DiceParity) => {
    if (waiting && mine && !pending) {
      setSelected(null);
      void send('roll', parity ? { parity } : {});
    }
  };

  return (
    <main className="classic relative isolate h-dvh overflow-hidden">
      <section className="classic-scene absolute inset-0">
        <GameScene
          game={game}
          selected={selected}
          onSelect={(item) => setSelected(item.index)}
          revealing={turn.phase === 'MOVING' && revealed !== turnNumber}
          onReveal={() => setRevealed(turnNumber)}
          onDraw={() => roll()}
          emote={emote}
          follow={follow}
          onMoveComplete={() => {
            if (mine && turn.phase === 'MOVING' && !turn.auto) setLandedTurn(turnNumber);
          }}
        />
      </section>
      <CenterBoardHUD
        game={game}
        limit={room.turn_limit}
        waiting={mine && waiting}
        clock={
          <span className="classic-time">
            <Timer size={20} />
            {room.deadline ? seconds : '–'} วิ
          </span>
        }
        pending={pending}
        draw={draw}
        roll={roll}
      />
      <EventFeed game={game} />
      <footer className="classic-tools">
        <button className="panel" disabled={turn.phase === 'MOVING'} onClick={() => setFollow(!follow)}>
          <Camera size={18} /> {follow ? 'Follow' : 'Overview'}
        </button>
        {isHost ? (
          <button
            className="panel"
            disabled={pending}
            title="ปรับความเร็วเกม (เฉพาะหัวหน้าห้อง)"
            onClick={() => void send('speed', { speed: nextSpeed })}
          >
            <Gauge size={18} /> {speed}x
          </button>
        ) : (
          <span className="panel px-3 py-2 inline-flex items-center gap-1" title="ความเร็วเกม (ปรับได้เฉพาะหัวหน้าห้อง)">
            <Gauge size={16} /> {speed}x
          </span>
        )}
        <button
          className="panel"
          aria-label={theme === 'dark' ? 'เปลี่ยนเป็นโทนสว่าง' : 'เปลี่ยนเป็นโทนมืด'}
          onClick={toggleTheme}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button
          className="panel"
          aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
          onClick={() => setMuted(toggleMute())}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <span className="panel px-3 py-2">{room.room_code}</span>
      </footer>
      <PlayerPanel game={game} online={online} userId={userId} hostId={room.host_id} />
      <GameLog
        entries={game.log}
        open={panel === 'log'}
        toggle={() => setPanel(panel === 'log' ? null : 'log')}
      />
      <EmoteBar
        react={react}
        open={panel === 'emote'}
        toggle={() => setPanel(panel === 'emote' ? null : 'emote')}
      />
      {turn.phase === 'MOVING' && <CardOverlay card={turn.card} dice={turn.dice} />}
      <LandedTileCard game={game} hidden={turn.phase === 'MOVING' || selected !== null} onInspect={setSelected} />
      {selected !== null && turn.phase !== 'MOVING' && (
        <TileDetailCard game={game} index={selected} onClose={() => setSelected(null)} />
      )}
      {turn.phase === 'RESOLVING_DEBT' && mine && (
        <DebtModal game={game} send={send} disabled={pending} seconds={seconds} />
      )}
      {turn.phase !== 'MOVING' && (!mine || (!waiting && turn.phase !== 'RESOLVING_DEBT')) && (
        <TurnChoicePanel
          game={game}
          mine={mine}
          disabled={pending}
          callbacks={{
            onOfferAccept: (level) => {
              if (turn.phase === 'OFFER') {
                void send(turn.offer, level === undefined ? {} : { level });
              }
            },
            onPass: () => void send('pass'),
            onChooseTile: (index) => {
              const cmd =
                turn.phase === 'CHOOSING_WARP'
                  ? 'warp'
                  : turn.phase === 'CHOOSING_FESTIVAL'
                    ? 'festival'
                    : 'startBuild';
              void send(cmd, { index });
            },
            onIslandRoll: () => void send('roll'),
            onIslandPay: () => void send('release'),
            onIslandSkip: () => void send('skip'),
            onChanceConfirm: () => void send('chance'),
            onMinigameGuess: (pick) => void send('guess', { pick }),
            onMinigameCashout: () => void send('cashout'),
            onUseShield: () => void send('shield'),
            onEndAction: () => void send('leave'),
            endLabel: 'กลับล็อบบี้',
          }}
        />
      )}
    </main>
  );
}
