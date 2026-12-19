import { readLibrary, type Selection } from '../../utils/customLibrary';
import { useEffect, useState } from 'react';
import { CenterBoardHUD } from './CenterBoardHUD';
import { PlayerPanel } from './PlayerPanel';
import { GameLog } from './GameLog';
import { EmoteBar } from './EmoteBar';
import { CardOverlay } from './CardOverlay';
import { EventFeed, TurnChoicePanel } from './TurnActions';
import { Camera, Gauge, Moon, Settings, Sun, Timer, Volume2, VolumeX, X } from 'lucide-react';
import type { GameSpeed, RoundLimit } from '../../types/game';
import { current, type Classic, type Action } from '../../utils/classicSandbox';
import { getRent, getBankSaleValue, hasColorMonopoly } from '../../utils/economy';
import { isMuted, toggleMute } from '../../utils/sfx';
import { useTheme } from '../../utils/theme';
import { ImagePreview } from '../editor/EditorControls';

const SPEEDS: readonly GameSpeed[] = [1, 1.5, 2];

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
    if (waiting && seconds === 0 && !settings) act({ type: 'roll' });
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
  const [muted, setMuted] = useState(isMuted);
  const [theme, toggleTheme] = useTheme();
  const speed: GameSpeed = game.speed ?? 1;
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
  const [count, setCount] = useState(game.players.length);
  const [limit, setLimit] = useState(game.roundLimit);
  const [selectedContent, setSelectedContent] = useState(selection);
  const player = current(game);
  const turn = game.turn;
  const waiting = turn.phase === 'WAITING_DRAW';
  const tile = selected === null ? undefined : game.board[selected];
  const moving = turn.phase === 'MOVING';
  const ownedPlots = game.board.filter((t) => t.kind === 'PROPERTY' && t.ownerId === player.id);

  return (
    <>
      <CenterBoardHUD
        game={game}
        waiting={waiting}
        limit={game.roundLimit}
        clock={<Clock key={game.turnNumber} game={game} settings={settings} act={act} />}
        draw={(direction) => act(direction ? { type: 'draw', direction } : { type: 'draw' })}
        roll={(parity) => act(parity ? { type: 'roll', parity } : { type: 'roll' })}
      />
      <EventFeed game={game} />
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
        <button
          className="panel"
          title="ปรับความเร็วในการเล่น"
          onClick={() => act({ type: 'speed', speed: nextSpeed })}
        >
          <Gauge size={18} /> {speed}x
        </button>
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
        <button className="panel" disabled={moving} aria-label="ตั้งค่าเกม" onClick={() => setSettings(true)}>
          <Settings size={20} />
        </button>
      </footer>
      {turn.phase === 'MOVING' && <CardOverlay card={turn.card} dice={turn.dice} />}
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
                ราคา {money(tile.price)} • {tile.level === 3 ? '🏰 แลนด์มาร์ก' : 'Lv.' + tile.level}
              </p>
              <p>
                ค่าเช่า {money(getRent({ ...tile, ownerId: tile.ownerId ?? 'preview' }, undefined, false, game.board))}{' '}
                {(tile.rentMultiplier ?? 1) > 1 && `• เทศกาล X${tile.rentMultiplier} `}
                {tile.ownerId && hasColorMonopoly(game.board, tile.ownerId, tile.zone) && '• 🎨ครบสี X2'}
              </p>
              <p>{game.players.find((p) => p.id === tile.ownerId)?.displayName ?? 'ที่ดินว่าง'}</p>
            </>
          )}
          {tile.kind === 'START' && <p>ผ่านรับ ฿2,000 • ตกพอดีเลือกอัปเกรดเมืองได้ทันที</p>}
          {tile.kind === 'ISLAND' && <p>ติดเกาะ 3 เทิร์น • ทอยเบิ้ลออกฟรี หรือจ่าย ฿500</p>}
          {tile.kind === 'CHANCE' && <p>สุ่มการ์ดดวง 10 แบบ (โบนัส, การ์ดนางฟ้า, ภาษี, วาร์ป ฯลฯ)</p>}
          {tile.kind === 'MINIGAME' && <p>ทายเหรียญหัว/ก้อยสูงสุด 3 รอบ ชิงแจ็กพอต ฿3,200</p>}
          <ImagePreview url={tile.imageUrl} alt={tile.name} />
        </aside>
      )}
      {turn.phase === 'RESOLVING_DEBT' && (
        <section className="classic-choice panel">
          <b>ขาด {money(turn.debt.amount - player.cash)} • ขายคืนธนาคาร 60%</b>
          {ownedPlots.map(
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
          <button onClick={() => act({ type: 'bankrupt' })}>ยอมล้มละลาย</button>
        </section>
      )}
      {!waiting && !moving && turn.phase !== 'RESOLVING_DEBT' && (
        <TurnChoicePanel
          game={game}
          callbacks={{
            onOfferAccept: (level) => act(level === undefined ? { type: 'accept' } : { type: 'accept', level }),
            onPass: () => act({ type: 'pass' }),
            onChooseTile: (index) => act({ type: 'choose', index }),
            onIslandRoll: () => act({ type: 'roll' }),
            onIslandPay: () => act({ type: 'accept' }),
            onIslandSkip: () => act({ type: 'pass' }),
            onChanceConfirm: () => act({ type: 'accept' }),
            onMinigameGuess: (pick) => act({ type: 'guess', pick }),
            onMinigameCashout: () => act({ type: 'accept' }),
            onUseShield: () => act({ type: 'accept' }),
            onEndAction: () => setSettings(true),
            endLabel: 'เล่นใหม่',
          }}
        />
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
