import type { EventCard } from '../../types/game';

export function CardOverlay({ card }: { card: EventCard }) {
  return (
    <aside role="status" className="room-card panel">
      <strong>
        {card.title} {card.steps > 0 ? '+' : ''}
        {card.steps} ก้าว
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
