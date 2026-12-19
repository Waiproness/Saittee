import type { OnlineGame } from '../../types/room';
import type { Classic } from '../../utils/classicSandbox';
const money = (value: number) => '฿' + value.toLocaleString('en-US');
import { ArrowDown, ArrowUp, Layers } from 'lucide-react';
import { getNetWorth } from '../../utils/economy';
import { canChoose, type Direction } from '../../utils/classicSandbox';
import type { ReactNode } from 'react';

export function CenterBoardHUD({
  game,
  clock,
  limit,
  waiting,
  draw,
  pending = false,
}: {
  game: Classic | OnlineGame;
  clock: ReactNode;
  limit: number;
  waiting: boolean;
  draw: (direction?: Direction) => void;
  pending?: boolean;
}) {
  const player = game.players.find((p) => p.id === game.currentPlayerId)!;
  const values = game.players.map((p) => getNetWorth(p, game.board));
  return (
    <>
      <header className="classic-bar panel">
        {clock}
        <b>
          รอบ {game.round}
          {limit ? '/' + limit : ' • ∞'}
        </b>
        <span>รวม {money(values.reduce((a, b) => a + b, 0))}</span>
      </header>
      {waiting && (
        <div className="draw-zone">
          <button
            disabled={pending || !canChoose(game, 'forward')}
            onClick={() => draw('forward')}
            title="เลือกการ์ดเดินหน้า"
          >
            <ArrowUp />
            เดินหน้า
          </button>
          <button className="classic-draw" disabled={pending} onClick={() => draw()}>
            <Layers />
            จั่วการ์ด
            <br />
            เหตุการณ์
          </button>
          <button
            disabled={pending || !canChoose(game, 'backward')}
            onClick={() => draw('backward')}
            title="เลือกการ์ดถอยหลัง"
          >
            <ArrowDown />
            ถอยหลัง
          </button>
          <small>ตัวช่วย {player.helperUsesLeft}/3</small>
        </div>
      )}
    </>
  );
}
