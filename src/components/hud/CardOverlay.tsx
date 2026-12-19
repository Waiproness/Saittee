import type { DiceRoll, EventCard } from '../../types/game';

const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'] as const;

export function CardOverlay({ card, dice }: { card: EventCard; dice?: DiceRoll | undefined }) {
  return (
    <aside role="status" className="room-card panel">
      {dice && (
        <div className="dice-banner">
          <span className="die-face">{FACES[dice.d1]}</span>
          <span className="die-face">{FACES[dice.d2]}</span>
          {dice.isDouble && <b className="double-tag">DOUBLE!</b>}
        </div>
      )}
      <strong>
        {card.title} ({card.steps > 0 ? '+' : ''}
        {card.steps} ก้าว)
      </strong>
      {card.imageUrl && (
        <img
          className="max-h-24 rounded-lg"
          alt=""
          src={card.imageUrl}
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
      )}
      <p>{card.description}</p>
      {Boolean(card.moneyDelta) && (
        <span>
          เงิน {card.moneyDelta! > 0 ? '+' : ''}
          {card.moneyDelta}
        </span>
      )}
    </aside>
  );
}
