import { useState, type ReactNode } from 'react';
import type { OnlineGame } from '../../types/room';
import { canChoose, type Classic, type DiceParity, type Direction } from '../../utils/classicSandbox';
import { ArrowDown, ArrowUp, Dices, Layers } from 'lucide-react';
import { getNetWorth } from '../../utils/economy';

const money = (value: number) => '฿' + value.toLocaleString('en-US');

export function CenterBoardHUD({
  game,
  clock,
  limit,
  waiting,
  draw,
  roll,
  pending = false,
}: {
  game: Classic | OnlineGame;
  clock: ReactNode;
  limit: number;
  waiting: boolean;
  draw: (direction?: Direction) => void;
  roll?: (parity?: DiceParity) => void;
  pending?: boolean;
}) {
  const [mode, setMode] = useState<'dice' | 'card'>('dice');
  const player = game.players.find((p) => p.id === game.currentPlayerId)!;
  const values = game.players.map((p) => getNetWorth(p, game.board));
  const useDice = Boolean(roll) && mode === 'dice';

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
          {useDice ? (
            <>
              <button
                disabled={pending || player.helperUsesLeft <= 0}
                onClick={() => roll!('odd')}
                title="ใช้ตัวช่วยบังคับแต้มคี่"
              >
                <b>1·3·5</b>
                แต้มคี่
              </button>
              <button className="classic-draw" disabled={pending} onClick={() => roll!()}>
                <Dices />
                {(player.doublesCount ?? 0) > 0 ? (
                  <>
                    ทอยต่อ!
                    <br />
                    เบิ้ล ×{player.doublesCount}
                  </>
                ) : (
                  <>
                    ทอยเต๋า
                    <br />2 ลูก
                  </>
                )}
              </button>
              <button
                disabled={pending || player.helperUsesLeft <= 0}
                onClick={() => roll!('even')}
                title="ใช้ตัวช่วยบังคับแต้มคู่ (มีลุ้นเบิ้ล!)"
              >
                <b>2·4·6</b>
                แต้มคู่
              </button>
            </>
          ) : (
            <>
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
            </>
          )}
          <small className="draw-meta">
            ตัวช่วย {player.helperUsesLeft}/3
            {roll && (
              <>
                {' · '}
                <button
                  type="button"
                  className="mode-toggle"
                  onClick={() => setMode(mode === 'dice' ? 'card' : 'dice')}
                >
                  {mode === 'dice' ? 'สลับใช้การ์ด' : 'สลับใช้เต๋า'}
                </button>
              </>
            )}
          </small>
        </div>
      )}
    </>
  );
}
