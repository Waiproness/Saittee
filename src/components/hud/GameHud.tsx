import { readLibrary, type Selection } from '../../utils/customLibrary';
import { useEffect, useState } from 'react';
import { CenterBoardHUD } from './CenterBoardHUD';
import { PlayerPanel } from './PlayerPanel';
import { GameLog } from './GameLog';
import { EmoteBar } from './EmoteBar';
import { Camera, Settings, Timer, Trophy, X } from 'lucide-react';
import type { RoundLimit } from '../../types/game';
import { current, offerLabels, type Classic, type Action } from '../../utils/classicSandbox';
import { getRent, getBankSaleValue } from '../../utils/economy';
import { ImagePreview } from '../editor/EditorControls';

interface Props {
  game: Classic;
  act: (action: Action) => void;
  selected: number | null;
  close: () => void;
  follow: boolean;
  toggle: () => void;
  settings: boolean;
  setSettings: (open: boolean) => void;
  selection: Selection;
  restart: (count: number, limit: RoundLimit, selectedContent: Selection) => void;
  react: (icon: string) => void;
}
const money = (value: number) => '฿' + value.toLocaleString('en-US');

function Clock({ game, act, settings }: Pick<Props, 'game' | 'act' | 'settings'>) {
  const [seconds, setSeconds] = useState(30);
  const waiting = game.turn.phase === 'WAITING_DRAW';
  useEffect(() => {
    if (!waiting || settings || !seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds, waiting, settings]);
  useEffect(() => {
    if (waiting && seconds === 0 && !settings) act({ type: 'draw' });
  }, [act, waiting, seconds, settings]);
  return (
    <span className="classic-time">
      <Timer size={20} />
      {waiting ? seconds : '–'} วิ
    </span>
  );
}

export function GameHud({
  game,
  act,
  selected,
  close,
  follow,
  toggle,
  settings,
  setSettings,
  restart,
  selection,
  react,
}: Props) {
  const [panel, setPanel] = useState<'log' | 'emote' | null>(null);
  const [count, setCount] = useState(game.players.length);
  const [limit, setLimit] = useState(game.roundLimit);
  const [selectedContent, setSelectedContent] = useState(selection);
  const player = current(game);
  const turn = game.turn;
  const waiting = turn.phase === 'WAITING_DRAW';
  const tile = selected === null ? undefined : game.board[selected];
  const moving = turn.phase === 'MOVING';
  const choosing = turn.phase === 'CHOOSING_WARP' || turn.phase === 'CHOOSING_FESTIVAL';
  const choices = game.board.filter(
    (t) => turn.phase === 'CHOOSING_WARP' || (t.kind === 'PROPERTY' && t.ownerId === player.id),
  );
  return (
    <>
      <CenterBoardHUD
        game={game}
        waiting={waiting}
        limit={game.roundLimit}
        clock={<Clock key={game.turnNumber} game={game} settings={settings} act={act} />}
        draw={(direction) => act(direction ? { type: 'draw', direction } : { type: 'draw' })}
      />
      <PlayerPanel game={game} />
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
      <footer className="classic-tools">
        <button className="panel" disabled={moving} onClick={toggle}>
          <Camera size={18} />
          {follow ? 'Follow' : 'Overview'}
        </button>
        <button className="panel" disabled={moving} aria-label="ตั้งค่าเกม" onClick={() => setSettings(true)}>
          <Settings size={20} />
        </button>
      </footer>
      {moving && (
        <output className="classic-message panel">
          {player.displayName} • {turn.card.title} {turn.card.steps > 0 ? '+' : ''}
          {turn.card.steps} ก้าว
        </output>
      )}
      {tile && (
        <aside className="classic-info panel">
          <button className="close" aria-label="ปิดข้อมูล" onClick={close}>
            <X />
          </button>
          <h2>
            #{tile.index} {tile.name}
          </h2>
          {tile.kind === 'PROPERTY' && (
            <>
              <p>
                ราคา {money(tile.price)} • Lv.{tile.level}
              </p>
              <p>
                ค่าเช่า {money(getRent({ ...tile, ownerId: tile.ownerId ?? 'preview' }))}{' '}
                {tile.rentMultiplier === 2 && 'X2'}
              </p>
              <p>{game.players.find((p) => p.id === tile.ownerId)?.displayName ?? 'ที่ดินว่าง'}</p>
            </>
          )}
          {tile.kind === 'START' && <p>เดินหน้าผ่านหรือถึง รับ ฿2,000</p>}
          {tile.kind === 'ISLAND' && <p>พักหนึ่งเทิร์นหรือจ่าย ฿500</p>}
          <ImagePreview url={tile.imageUrl} alt={tile.name} />
        </aside>
      )}
      {!waiting && !moving && (
        <section className="classic-choice panel">
          {turn.phase === 'OFFER' && (
            <>
              <b>{game.board[player.position]!.name}</b>
              <button onClick={() => act({ type: 'accept' })}>
                {offerLabels[turn.offer]} {money(turn.cost)}
              </button>
              <button onClick={() => act({ type: 'pass' })}>ผ่าน</button>
            </>
          )}
          {choosing && (
            <select
              aria-label="เลือกช่อง"
              value=""
              onChange={(e) => act({ type: 'choose', index: Number(e.target.value) })}
            >
              <option disabled value="">
                {turn.phase === 'CHOOSING_WARP' ? 'เลือกช่องวาร์ป' : 'เลือกแปลงจัดเทศกาล X2'}
              </option>
              {choices.map((t) => (
                <option key={t.index} value={t.index}>
                  {t.index} {t.name}
                </option>
              ))}
            </select>
          )}
          {turn.phase === 'CHOOSING_ISLAND_RELEASE' && (
            <>
              <button onClick={() => act({ type: 'pass' })}>พัก 1 เทิร์น</button>
              <button disabled={player.cash < 500} onClick={() => act({ type: 'accept' })}>
                จ่าย ฿500 ออกจากเกาะ
              </button>
            </>
          )}
          {turn.phase === 'RESOLVING_DEBT' && (
            <>
              <b>ขาด {money(turn.debt.amount - player.cash)} • ขายคืน 60%</b>
              {choices.map(
                (t) =>
                  t.kind === 'PROPERTY' && (
                    <div key={t.index}>
                      {t.name}
                      {t.level > 0 && (
                        <button onClick={() => act({ type: 'sell', index: t.index, kind: 'BUILDING' })}>
                          ขายอาคาร {money(getBankSaleValue(t, 'BUILDING'))}
                        </button>
                      )}
                      <button onClick={() => act({ type: 'sell', index: t.index, kind: 'PROPERTY' })}>
                        ขายแปลง {money(getBankSaleValue(t, 'PROPERTY'))}
                      </button>
                    </div>
                  ),
              )}
            </>
          )}
          {turn.phase === 'GAME_OVER' && (
            <>
              <Trophy /> ผู้ชนะ{' '}
              {game.players
                .filter((p) => turn.winnerIds.includes(p.id))
                .map((p) => p.displayName)
                .join(', ')}
              <button onClick={() => setSettings(true)}>เล่นใหม่</button>
            </>
          )}
        </section>
      )}
      {settings && (
        <div className="classic-shade">
          <section className="classic-choice panel" role="dialog" aria-label="ตั้งค่าเกม">
            <button className="close" aria-label="ปิด" onClick={() => setSettings(false)}>
              <X />
            </button>
            <h2>เกมออฟไลน์</h2>
            <div>
              {[2, 3, 4].map((n) => (
                <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>
                  {n} คน
                </button>
              ))}
            </div>
            <div>
              {([15, 20] as const).map((n) => (
                <button key={n} aria-pressed={limit === n} onClick={() => setLimit(n)}>
                  {n} รอบ
                </button>
              ))}
            </div>
            <div className="grid gap-2 w-full text-left">
              {(['board', 'deck', 'character'] as const).map((kind) => {
                const labels = { board: 'กระดาน', deck: 'สำรับ', character: 'ตัวละครผู้เล่น 1' };
                return (
                  <label key={kind} className="grid text-sm">
                    {labels[kind]}
                    <select
                      value={selectedContent[kind]}
                      onChange={(e) => setSelectedContent({ ...selectedContent, [kind]: e.target.value })}
                    >
                      <option value="">ค่าเริ่มต้น</option>
                      {readLibrary(kind).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
            <button
              onClick={() => {
                restart(count, limit, selectedContent);
                setPanel(null);
              }}
            >
              เริ่มเกมใหม่
            </button>
            <nav className="flex gap-5">
              <a href="#studio">Studio</a>
              <a href="#lobby">เล่นกับเพื่อน</a>
            </nav>
          </section>
        </div>
      )}
    </>
  );
}
