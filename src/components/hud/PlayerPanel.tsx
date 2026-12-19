import type { OnlineGame } from '../../types/room';
import type { Classic } from '../../utils/classicSandbox';
const money = (value: number) => '฿' + value.toLocaleString('en-US');
import type { CSSProperties } from 'react';
import { Coins } from 'lucide-react';
import { getNetWorth } from '../../utils/economy';

export function PlayerPanel({
  game,
  online,
  userId,
  hostId,
}: {
  game: Classic | OnlineGame;
  online?: string[];
  userId?: string;
  hostId?: string;
}) {
  const values = game.players.map((p) => getNetWorth(p, game.board));
  return (
    <>
      {game.players.map((p, i) => (
        <article
          key={p.id}
          className={'score panel seat-' + i}
          aria-current={p.id === game.currentPlayerId}
          style={{ '--pawn': p.character.color } as CSSProperties}
        >
          {p.character.badgeUrl && (
            <img
              className="player-badge flex-none"
              src={p.character.badgeUrl}
              alt=""
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          )}
          <div className={'avatar ' + p.character.shape}>
            <div>
              <i />
              <i />
            </div>
          </div>
          <div className="min-w-0 grow">
            <h2 className="truncate" title={p.displayName}>
              {p.displayName}
            </h2>
            <strong>
              <Coins size={18} />
              {money(p.cash)}
            </strong>
            <small>{p.status === 'BANKRUPT' ? 'ล้มละลาย' : 'ทรัพย์สิน ' + money(values[i]!)}</small>
            {online && (
              <small className="block">
                {userId === p.id && 'คุณ · '}
                {hostId === p.id && 'Host · '}
                {online.includes(p.id) ? 'ออนไลน์' : 'ออฟไลน์'}
              </small>
            )}
            {p.hasFreeRent && <small className="block">Free Rent ×1</small>}
            {p.skipTurns > 0 && <small className="block">ติดเกาะ {p.skipTurns} เทิร์น</small>}
          </div>
          <b className="rank">ที่ {1 + values.filter((v) => v > values[i]!).length}</b>
        </article>
      ))}
    </>
  );
}
