import { useState } from 'react';
import { GameScene } from '../components/3d/GameScene';
import { Camera, Gauge, Moon, Sun, Timer, Volume2, VolumeX } from 'lucide-react';
import { CenterBoardHUD } from '../components/hud/CenterBoardHUD';
import { EmoteBar } from '../components/hud/EmoteBar';
import type { DiceParity, Direction } from '../utils/classicSandbox';
import { PlayerPanel } from '../components/hud/PlayerPanel';
import { GameLog } from '../components/hud/GameLog';
import { CardOverlay } from '../components/hud/CardOverlay';
import { DebtModal } from '../components/hud/DebtModal';
import { EventFeed, TurnChoicePanel } from '../components/hud/TurnActions';
import { ImagePreview } from '../components/editor/EditorControls';
import type { GameSpeed } from '../types/game';
import type { Room, SendAction } from '../types/room';
import { getRent, hasColorMonopoly } from '../utils/economy';
import { isMuted, toggleMute } from '../utils/sfx';
import { useTheme } from '../utils/theme';

const SPEEDS: readonly GameSpeed[] = [1, 1.5, 2];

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
  const [selected, setSelected] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [muted, setMuted] = useState(isMuted);
  const [theme, toggleTheme] = useTheme();
  const isHost = userId === room.host_id;
  const speed: GameSpeed = game.speed ?? 1;
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
  const active = game.players.find((p) => p.id === game.currentPlayerId)!;
  const mine = active.id === userId;
  const waiting = turn.phase === 'WAITING_DRAW';
  const tile = selected === null ? undefined : game.board[selected];
  const [panel, setPanel] = useState<'log' | 'emote' | null>(null);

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
            if (mine && turn.phase === 'MOVING' && !turn.auto) void send('land');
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
      {tile && turn.phase !== 'MOVING' && (
        <aside className="classic-info panel">
          <button className="close" aria-label="ปิดข้อมูล" onClick={() => setSelected(null)}>
            ×
          </button>
          <h2>
            #{tile.index} {tile.name}
          </h2>
          {tile.kind === 'PROPERTY' && (
            <p>
              ราคา ฿{tile.price.toLocaleString('en-US')} •{' '}
              {tile.level === 3 ? '🏰 แลนด์มาร์ก' : 'Lv.' + tile.level} • ค่าเช่า ฿
              {getRent({ ...tile, ownerId: tile.ownerId ?? 'preview' }, undefined, false, game.board).toLocaleString(
                'en-US',
              )}
              {(tile.rentMultiplier ?? 1) > 1 ? ` (X${tile.rentMultiplier})` : ''}
              {tile.ownerId && hasColorMonopoly(game.board, tile.ownerId, tile.zone) ? ' (🎨ครบสี X2)' : ''}
            </p>
          )}
          <ImagePreview url={tile.imageUrl} alt={tile.name} />
        </aside>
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
