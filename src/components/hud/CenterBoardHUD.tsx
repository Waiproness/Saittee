import type { ReactNode } from 'react';
import type { OnlineGame } from '../../types/room';
import type { Classic, DiceParity, Direction } from '../../utils/classicSandbox';
import { Dices } from 'lucide-react';
import { getNetWorth } from '../../utils/economy';

const money = (value: number) => '฿' + value.toLocaleString('en-US');

export function CenterBoardHUD({
  game,
  clock,
  limit,
  waiting,
  roll,
  pending = false,
}: {
  game: Classic | OnlineGame;
  clock: ReactNode;
  limit: number;
  waiting: boolean;
  draw?: (direction?: Direction) => void;
  roll: (parity?: DiceParity) => void;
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
            disabled={pending || player.helperUsesLeft <= 0}
            onClick={() => roll('odd')}
            title="ใช้ตัวช่วยบังคับแต้มคี่"
          >
            <b>1·3·5</b>
            แต้มคี่
          </button>
          <button className="classic-draw" disabled={pending} onClick={() => roll()}>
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
            onClick={() => roll('even')}
            title="ใช้ตัวช่วยบังคับแต้มคู่ (มีลุ้นเบิ้ล!)"
          >
            <b>2·4·6</b>
            แต้มคู่
          </button>
          <small className="draw-meta">🎲 ทอยเต๋าเปิดการ์ดตามแต้ม · ตัวช่วย {player.helperUsesLeft}/3</small>
        </div>
      )}
    </>
  );
}
