import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Coins } from 'lucide-react';
import type { OnlineGame } from '../../types/room';
import type { Classic } from '../../utils/classicSandbox';
import { countOwnedZones, getNetWorth } from '../../utils/economy';

const money = (value: number) => '฿' + value.toLocaleString('en-US');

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
  const prevCash = useRef<Record<string, number>>({});
  const [deltas, setDeltas] = useState<Record<string, { amount: number; key: number }>>({});

  useEffect(() => {
    const updates: Record<string, { amount: number; key: number }> = {};
    for (const p of game.players) {
      const prev = prevCash.current[p.id];
      if (prev !== undefined && prev !== p.cash) {
        updates[p.id] = { amount: p.cash - prev, key: Date.now() + Math.random() };
      }
      prevCash.current[p.id] = p.cash;
    }
    if (!Object.keys(updates).length) return;
    setDeltas((cur) => ({ ...cur, ...updates }));
    const timer = setTimeout(() => {
      setDeltas((cur) => {
        const next = { ...cur };
        for (const id of Object.keys(updates)) {
          if (next[id]?.key === updates[id]!.key) delete next[id];
        }
        return next;
      });
    }, 2600);
    return () => clearTimeout(timer);
  }, [game.players]);

  return (
    <>
      {game.players.map((p, i) => {
        const zones = countOwnedZones(game.board, p.id);
        const delta = deltas[p.id];
        return (
          <article
            key={p.id}
            className={'score panel seat-' + i}
            aria-current={p.id === game.currentPlayerId}
            style={{ '--pawn': p.character.color } as CSSProperties}
          >
            {delta && (
              <span
                key={delta.key}
                className={'cash-delta ' + (delta.amount >= 0 ? 'gain' : 'loss')}
              >
                {delta.amount >= 0 ? '+' : '-'}
                {money(Math.abs(delta.amount))}
              </span>
            )}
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
              {(p.hasFreeRent || (p.shields ?? 0) > 0 || zones > 0 || (p.doublesCount ?? 0) > 0) && (
                <small className="block font-semibold">
                  {p.hasFreeRent && '🛡️Free '}
                  {(p.shields ?? 0) > 0 && `👼×${p.shields} `}
                  {zones > 0 && `🎨${zones}/3สี `}
                  {(p.doublesCount ?? 0) > 0 && `🎲เบิ้ล×${p.doublesCount}`}
                </small>
              )}
              {p.skipTurns > 0 && <small className="block">🏝️ ติดเกาะ {p.skipTurns} เทิร์น</small>}
            </div>
            <b className="rank">ที่ {1 + values.filter((v) => v > values[i]!).length}</b>
          </article>
        );
      })}
    </>
  );
}
