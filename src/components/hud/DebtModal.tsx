import { useState } from 'react';
import type { OnlineGame, SendAction } from '../../types/room';
import { getBankSaleValue } from '../../utils/economy';

interface Props {
  game: OnlineGame;
  send: SendAction;
  disabled: boolean;
  seconds: number;
}

export function DebtModal({ game, send, disabled, seconds }: Props) {
  const [confirm, setConfirm] = useState(false);
  if (game.turn.phase !== 'RESOLVING_DEBT') return null;
  const { debt } = game.turn;
  const player = game.players.find((item) => item.id === debt.debtorId)!;
  return (
    <div className="debt-backdrop">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="ชำระหนี้"
        className="room-debt panel"
        aria-live="polite"
      >
        <h2>ขาดอีก {(debt.amount - player.cash).toLocaleString('en-US')} ฿</h2>
        <p>ขายคืนธนาคาร 60% เพื่อชำระหนี้ {debt.amount.toLocaleString('en-US')} ฿</p>
        <p className="studio-warning my-3">
          เหลือ {seconds} วิ เมื่อหมดเวลาระบบจะขายทั้งแปลงตามลำดับช่องจนจ่ายครบหรือทรัพย์หมด
        </p>
        {game.board.map(
          (tile) =>
            tile.kind === 'PROPERTY' &&
            tile.ownerId === player.id && (
              <div key={tile.index} className="my-3">
                <strong>
                  {tile.name} Lv.{tile.level}
                </strong>
                <div className="flex gap-2 flex-wrap">
                  {tile.level > 0 && (
                    <button
                      disabled={disabled}
                      onClick={() => send('sell', { index: tile.index, kind: 'BUILDING' })}
                    >
                      ขาย 1 ระดับ +{getBankSaleValue(tile, 'BUILDING')}
                    </button>
                  )}
                  <button
                    disabled={disabled}
                    onClick={() => send('sell', { index: tile.index, kind: 'PROPERTY' })}
                  >
                    ขายทั้งแปลง +{getBankSaleValue(tile, 'PROPERTY')}
                  </button>
                </div>
              </div>
            ),
        )}
        <button disabled={disabled} onClick={() => (confirm ? send('bankrupt') : setConfirm(true))}>
          {confirm ? 'ยืนยันสละทรัพย์ทั้งหมดและออกจากเกม' : 'ล้มละลาย'}
        </button>
        {confirm && <button onClick={() => setConfirm(false)}>ยกเลิก</button>}
      </section>
    </div>
  );
}
