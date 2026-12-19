import { useState } from 'react';
import { GameScene } from '../components/3d/GameScene';
import { Camera, Timer } from 'lucide-react';
import { CenterBoardHUD } from '../components/hud/CenterBoardHUD';
import { EmoteBar } from '../components/hud/EmoteBar';
import type { Direction } from '../utils/classicSandbox';
import { PlayerPanel } from '../components/hud/PlayerPanel';
import { GameLog } from '../components/hud/GameLog';
import { CardOverlay } from '../components/hud/CardOverlay';
import { DebtModal } from '../components/hud/DebtModal';
import { ImagePreview } from '../components/editor/EditorControls';
import type { Room, SendAction } from '../types/room';
import { getRent } from '../utils/economy';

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
const offers = { buy: 'ซื้อที่ดิน', upgrade: 'อัปเกรด', takeover: 'ซื้อต่อ' };

export function RoomGame({ room, userId, online, seconds, pending, send, emote, react }: Props) {
  const game = room.game_state;
  const { turn, turnNumber } = game;
  const [revealed, setRevealed] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const active = game.players.find((p) => p.id === game.currentPlayerId)!;
  const mine = active.id === userId;
  const waiting = turn.phase === 'WAITING_DRAW';
  const tile = selected === null ? undefined : game.board[selected];
  const [panel, setPanel] = useState<'log' | 'emote' | null>(null);
  const draw = (direction?: Direction) => {
    if (waiting && mine && !pending) {
      setSelected(null);
      void send('draw', { direction });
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
          onDraw={() => draw()}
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
      />
      <footer className="classic-tools">
        <button className="panel" disabled={turn.phase === 'MOVING'} onClick={() => setFollow(!follow)}>
          <Camera size={18} /> {follow ? 'Follow' : 'Overview'}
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
      {turn.phase === 'MOVING' && <CardOverlay card={turn.card} />}
      {tile && turn.phase !== 'MOVING' && (
        <aside className="classic-info panel">
          <button className="close" aria-label="ปิดข้อมูล" onClick={() => setSelected(null)}>
            ×
          </button>
          <h2>{tile.name}</h2>
          {tile.kind === 'PROPERTY' && (
            <p>
              ราคา {tile.price} • ค่าเช่า {getRent({ ...tile, ownerId: tile.ownerId ?? 'preview' })}
            </p>
          )}
          <ImagePreview url={tile.imageUrl} alt={tile.name} />
        </aside>
      )}
      {turn.phase === 'RESOLVING_DEBT' && mine && (
        <DebtModal game={game} send={send} disabled={pending} seconds={seconds} />
      )}
      {turn.phase !== 'MOVING' && (!mine || (!waiting && turn.phase !== 'RESOLVING_DEBT')) && (
        <fieldset className="classic-choice panel max-w-[90vw] break-words" disabled={pending}>
          {turn.phase === 'GAME_OVER' ? (
            <div className="text-center">
              <h2>
                ผู้ชนะ{' '}
                {game.players
                  .filter((p) => turn.winnerIds.includes(p.id))
                  .map((p) => p.displayName)
                  .join(', ')}
              </h2>
              <button onClick={() => send('leave')}>กลับล็อบบี้</button>
            </div>
          ) : !mine ? (
            <span className="max-w-56 truncate">รอ {active.displayName} เล่น</span>
          ) : (
            <>
              {turn.phase === 'OFFER' && (
                <>
                  <button className="primary" onClick={() => send(turn.offer)}>
                    {offers[turn.offer]} {game.board[active.position]?.name}{' '}
                    {turn.cost.toLocaleString('en-US')} ฿
                  </button>
                  <button onClick={() => send('pass')}>ผ่าน</button>
                </>
              )}
              {turn.phase === 'CHOOSING_ISLAND_RELEASE' && (
                <>
                  <button onClick={() => send('skip')}>พัก 1 เทิร์น</button>
                  <button disabled={active.cash < 500} onClick={() => send('release')}>
                    จ่าย 500 ออกจากเกาะ
                  </button>
                </>
              )}
              {(turn.phase === 'CHOOSING_WARP' || turn.phase === 'CHOOSING_FESTIVAL') && (
                <select
                  value=""
                  className="max-w-full"
                  aria-label="เลือกช่อง"
                  onChange={(event) =>
                    send(turn.phase === 'CHOOSING_WARP' ? 'warp' : 'festival', { index: Number(event.target.value) })
                  }
                >
                  <option value="" disabled>
                    {turn.phase === 'CHOOSING_WARP' ? 'เลือกจุดวาร์ป' : 'เลือกที่ดินจัดเทศกาล X2'}
                  </option>
                  {game.board
                    .filter((t) => turn.phase === 'CHOOSING_WARP' || (t.kind === 'PROPERTY' && t.ownerId === userId))
                    .map((item) => (
                      <option key={item.index} value={item.index}>
                        {item.index} {item.name}
                      </option>
                    ))}
                </select>
              )}
            </>
          )}
        </fieldset>
      )}
    </main>
  );
}
