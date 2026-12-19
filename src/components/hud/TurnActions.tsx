import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { BuildingLevel, VictoryReason } from '../../types/game';
import { current, type Classic, type CoinSide } from '../../utils/classicSandbox';
import {
  countOwnedZones,
  getLevelCost,
  getNetWorth,
  getUpgradeCost,
  getVictoryWarnings,
} from '../../utils/economy';
import { playSfx, sfxForLog } from '../../utils/sfx';

const money = (v: number) => '฿' + v.toLocaleString('en-US');

const REASON_LABELS: Record<VictoryReason, string> = {
  TRIPLE_COLOR: '🌈 Triple Victory • ครอบครองครบ 3 โซนสี!',
  LINE_MONOPOLY: '⚡ Line Victory • ครอบครองครบยกแถว!',
  BANKRUPT: '💥 Knockout Victory • คู่แข่งล้มละลายหมด!',
  ROUNDS: '⏱️ จบครบจำนวนรอบ • ตัดสินจากมูลค่าทรัพย์สินรวม',
};

const LEVEL_NAMES: readonly string[] = ['ที่ดินเปล่า (Lv.0)', 'บ้าน 1 หลัง (Lv.1)', 'โรงแรม (Lv.2)', 'แลนด์มาร์ก 🏰 (Lv.3)'];

export function EventFeed({ game }: { game: Classic }) {
  const latest = game.log[0];
  const [toast, setToast] = useState<string | null>(null);
  const prevLen = useRef(0);
  const prevTop = useRef<string | undefined>(undefined);
  const phase = game.turn.phase;

  useEffect(() => {
    if (phase === 'GAME_OVER') playSfx('win');
  }, [phase]);

  useEffect(() => {
    if (!latest || (latest === prevTop.current && game.log.length === prevLen.current)) return;
    prevTop.current = latest;
    prevLen.current = game.log.length;
    sfxForLog(latest);
    setToast(latest);
    const t = setTimeout(() => setToast((cur) => (cur === latest ? null : cur)), 3800);
    return () => clearTimeout(t);
  }, [latest, game.log.length]);

  const warnings = getVictoryWarnings(game.players, game.board);

  return (
    <div className="event-feed" aria-live="polite">
      {toast && <output className="event-toast panel">{toast}</output>}
      {phase !== 'GAME_OVER' &&
        warnings.map((w, i) => (
          <div key={i} className="victory-warn panel">
            {w}
          </div>
        ))}
    </div>
  );
}

export interface ChoiceCallbacks {
  onOfferAccept: (level?: BuildingLevel) => void;
  onPass: () => void;
  onChooseTile: (index: number) => void;
  onIslandRoll: () => void;
  onIslandPay: () => void;
  onIslandSkip: () => void;
  onChanceConfirm: () => void;
  onMinigameGuess: (pick: CoinSide) => void;
  onMinigameCashout: () => void;
  onUseShield: () => void;
  onEndAction: () => void;
  endLabel: string;
}

export function TurnChoicePanel({
  game,
  mine = true,
  disabled = false,
  callbacks,
}: {
  game: Classic;
  mine?: boolean;
  disabled?: boolean;
  callbacks: ChoiceCallbacks;
}) {
  const turn = game.turn;
  const active = current(game);

  if (turn.phase === 'GAME_OVER') {
    const standings = [...game.players]
      .map((p) => {
        const plots = game.board.filter((t) => t.kind === 'PROPERTY' && t.ownerId === p.id);
        const landmarks = plots.filter((t) => t.kind === 'PROPERTY' && t.level === 3).length;
        return {
          player: p,
          worth: getNetWorth(p, game.board),
          plots: plots.length,
          landmarks,
          zones: countOwnedZones(game.board, p.id),
          won: turn.winnerIds.includes(p.id),
        };
      })
      .sort((a, b) => Number(b.won) - Number(a.won) || b.worth - a.worth);

    return (
      <section className="classic-choice panel max-w-[92vw]">
        <div className="flex items-center gap-2 text-lg font-bold">
          <Trophy className="text-amber-500" />
          <span>
            ผู้ชนะ: {standings.filter((s) => s.won).map((s) => s.player.displayName).join(', ')}
          </span>
        </div>
        {turn.reason && <p className="victory-badge">{REASON_LABELS[turn.reason]}</p>}
        <div className="gameover-table">
          {standings.map((s, idx) => (
            <div key={s.player.id} className={'gameover-row' + (s.won ? ' winner' : '')}>
              <span>
                #{idx + 1} <b>{s.player.displayName}</b>{' '}
                {s.player.status === 'BANKRUPT' && <small>(ล้มละลาย)</small>}
              </span>
              <span>
                ทรัพย์สิน <b>{money(s.worth)}</b> <small>(เงินสด {money(s.player.cash)} • {s.plots} เมือง • 🏰{s.landmarks} • 🎨{s.zones} สี)</small>
              </span>
            </div>
          ))}
        </div>
        <button disabled={disabled} onClick={callbacks.onEndAction}>
          {callbacks.endLabel}
        </button>
      </section>
    );
  }

  if (!mine) {
    return (
      <section className="classic-choice panel max-w-[90vw]">
        <span className="max-w-64 truncate">รอ {active.displayName} ตัดสินใจ…</span>
      </section>
    );
  }

  if (turn.phase === 'OFFER') {
    const tile = game.board[active.position]!;
    if (tile.kind !== 'PROPERTY') return null;

    if (turn.offer === 'buy') {
      const levels = ([0, 1, 2] as const).filter((lv) => getLevelCost(tile, lv) <= active.cash);
      return (
        <fieldset className="classic-choice panel max-w-[92vw]" disabled={disabled}>
          <b>🏠 ซื้อ {tile.name}</b>
          <div className="flex flex-wrap justify-center">
            {levels.map((lv) => (
              <button key={lv} onClick={() => callbacks.onOfferAccept(lv === 0 ? undefined : lv)}>
                {LEVEL_NAMES[lv]} • {money(getLevelCost(tile, lv))}
              </button>
            ))}
            <button onClick={callbacks.onPass}>ผ่าน</button>
          </div>
        </fieldset>
      );
    }

    if (turn.offer === 'upgrade') {
      const levels = ([1, 2, 3] as const).filter(
        (lv) => lv > tile.level && getLevelCost(tile, lv) <= active.cash,
      );
      const nextLv = ([1, 2, 3, 3] as const)[tile.level];
      return (
        <fieldset className="classic-choice panel max-w-[92vw]" disabled={disabled}>
          <b>🔨 พัฒนา {tile.name} (ปัจจุบัน Lv.{tile.level})</b>
          <div className="flex flex-wrap justify-center">
            {levels.map((lv) => (
              <button key={lv} onClick={() => callbacks.onOfferAccept(lv === nextLv ? undefined : lv)}>
                อัปเป็น {LEVEL_NAMES[lv]} • {money(getLevelCost(tile, lv))}
              </button>
            ))}
            <button onClick={callbacks.onPass}>ผ่าน</button>
          </div>
        </fieldset>
      );
    }

    const landmarkTotal = tile.level < 3 ? getLevelCost(tile, 3, turn.cost) : Infinity;
    return (
      <fieldset className="classic-choice panel max-w-[92vw]" disabled={disabled}>
        <b>💼 ซื้อกิจการต่อ: {tile.name} (Lv.{tile.level})</b>
        <div className="flex flex-wrap justify-center">
          <button onClick={() => callbacks.onOfferAccept()}>
            ซื้อต่อ {money(turn.cost)}
          </button>
          {landmarkTotal <= active.cash && (
            <button onClick={() => callbacks.onOfferAccept(3)}>
              🏰 ซื้อต่อ + สร้างแลนด์มาร์กทันที {money(landmarkTotal)}
            </button>
          )}
          <button onClick={callbacks.onPass}>ผ่าน</button>
        </div>
      </fieldset>
    );
  }

  if (turn.phase === 'CHANCE') {
    const { card } = turn;
    return (
      <fieldset
        className={'classic-choice panel chance-modal ' + (card.tone === 'good' ? 'chance-good' : 'chance-bad')}
        disabled={disabled}
      >
        <small className="uppercase tracking-wider font-bold">
          {card.tone === 'good' ? '✨ การ์ดดวงนำโชค' : '⚡ การ์ดดวงวิบากกรรม'}
        </small>
        <h2 className="text-xl">{card.title}</h2>
        <p>{card.description}</p>
        <button onClick={callbacks.onChanceConfirm}>ตกลง • รับผลการ์ด</button>
      </fieldset>
    );
  }

  if (turn.phase === 'MINIGAME') {
    const nextPrize = ([800, 1600, 3200] as const)[turn.round - 1]!;
    return (
      <fieldset className="classic-choice panel max-w-[92vw]" disabled={disabled}>
        <b>🎮 มินิเกมทายเหรียญ • รอบที่ {turn.round}/3</b>
        {turn.lastFlip && (
          <p className="text-emerald-700 font-bold">
            🪙 รอบก่อนออก{turn.lastFlip === 'heads' ? 'หัว' : 'ก้อย'}! เงินรางวัลสะสม {money(turn.pot)}
          </p>
        )}
        <p className="text-sm">
          ทายถูกรอบนี้รับ <b>{money(nextPrize)}</b> (ทายผิดอดเงินสะสมทั้งหมด!)
        </p>
        <div className="flex flex-wrap justify-center">
          <button onClick={() => callbacks.onMinigameGuess('heads')}>🪙 ทายหัว (Heads)</button>
          <button onClick={() => callbacks.onMinigameGuess('tails')}>🪙 ทายก้อย (Tails)</button>
          {turn.pot > 0 ? (
            <button onClick={callbacks.onMinigameCashout}>💰 หยุดรับเงิน {money(turn.pot)}</button>
          ) : (
            <button onClick={callbacks.onPass}>ข้าม</button>
          )}
        </div>
      </fieldset>
    );
  }

  if (turn.phase === 'CHOOSING_SHIELD') {
    const tile = game.board[active.position]!;
    const owner = game.players.find((p) => p.id === turn.ownerId)?.displayName ?? 'คู่แข่ง';
    return (
      <fieldset className="classic-choice panel max-w-[92vw]" disabled={disabled}>
        <b>👼 ตกเมือง {tile.name} ของ {owner}</b>
        <p>ค่าผ่านทาง {money(turn.rent)} • คุณมีการ์ดนางฟ้า {active.shields ?? 0} ใบ</p>
        <div className="flex flex-wrap justify-center">
          <button onClick={callbacks.onUseShield}>👼 ใช้การ์ดนางฟ้า (ฟรีค่าเช่า!)</button>
          <button onClick={callbacks.onPass}>จ่ายค่าเช่า {money(turn.rent)} (เก็บการ์ดไว้)</button>
        </div>
      </fieldset>
    );
  }

  if (turn.phase === 'CHOOSING_ISLAND_RELEASE') {
    return (
      <fieldset className="classic-choice panel max-w-[92vw]" disabled={disabled}>
        <b>🏝️ ติดเกาะร้าง (เหลือ {active.skipTurns} เทิร์น)</b>
        <div className="flex flex-wrap justify-center">
          <button onClick={callbacks.onIslandRoll}>🎲 ทอยลุ้นเบิ้ลออกฟรี!</button>
          <button disabled={active.cash < 500} onClick={callbacks.onIslandPay}>
            🚤 จ่าย ฿500 ออกทันที
          </button>
          <button onClick={callbacks.onIslandSkip}>พักรอ 1 เทิร์น</button>
        </div>
      </fieldset>
    );
  }

  if (
    turn.phase === 'CHOOSING_WARP' ||
    turn.phase === 'CHOOSING_FESTIVAL' ||
    turn.phase === 'CHOOSING_START_BUILD'
  ) {
    const options = game.board.filter((t) => {
      if (turn.phase === 'CHOOSING_WARP') return true;
      if (t.kind !== 'PROPERTY' || t.ownerId !== active.id) return false;
      if (turn.phase === 'CHOOSING_FESTIVAL') return true;
      return t.level < 3 && (getUpgradeCost(t) ?? Infinity) <= active.cash;
    });
    const label =
      turn.phase === 'CHOOSING_WARP'
        ? '🌀 เลือกช่องที่จะวาร์ปไป'
        : turn.phase === 'CHOOSING_FESTIVAL'
          ? '🎊 เลือกเมืองจัดเทศกาลคูณค่าเช่า (X2 → X4)'
          : '🌟 โบนัสช่อง START: เลือกเมืองที่จะอัปเกรดทันที';
    return (
      <fieldset className="classic-choice panel max-w-[92vw]" disabled={disabled}>
        <b>{label}</b>
        <select
          aria-label="เลือกช่อง"
          value=""
          className="max-w-full"
          onChange={(e) => callbacks.onChooseTile(Number(e.target.value))}
        >
          <option disabled value="">
            -- เลือกเป้าหมาย --
          </option>
          {options.map((t) => (
            <option key={t.index} value={t.index}>
              #{t.index} {t.name}
              {turn.phase === 'CHOOSING_START_BUILD' && t.kind === 'PROPERTY'
                ? ` (Lv.${t.level}→${t.level + 1} • ${money(getUpgradeCost(t) ?? 0)})`
                : turn.phase === 'CHOOSING_FESTIVAL' && t.kind === 'PROPERTY' && (t.rentMultiplier ?? 1) >= 2
                  ? ' (อัปเป็น X4!)'
                  : ''}
            </option>
          ))}
        </select>
        {turn.phase !== 'CHOOSING_WARP' && <button onClick={callbacks.onPass}>ข้าม</button>}
      </fieldset>
    );
  }

  return null;
}
