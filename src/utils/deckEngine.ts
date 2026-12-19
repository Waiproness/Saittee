import type { DeckState, EventCard } from '../types/game.ts';
import { isCardSteps } from './movement.ts';
import { shuffle } from './shuffle.ts';

export const MIN_DECK_SIZE = 10;
type CardDraft = Omit<EventCard, 'steps'> & { steps: number };

export function validateDeck(cards: readonly CardDraft[]): string[] {
  const errors: string[] = [];
  if (cards.length < MIN_DECK_SIZE) errors.push('สำรับต้องมีอย่างน้อย 10 ใบ');

  cards.forEach((card, index) => {
    const label = `การ์ดใบที่ ${index + 1}`;
    if (!card.title.trim()) errors.push(`${label} ต้องมีชื่อ`);
    if (!card.description.trim()) errors.push(`${label} ต้องมีคำอธิบาย`);
    if (!isCardSteps(card.steps)) errors.push(`${label} ต้องเดิน +2 ถึง +12 หรือ -1 ถึง -6 ก้าว`);
    if (card.moneyDelta !== undefined && !Number.isSafeInteger(card.moneyDelta)) {
      errors.push(`${label} จำนวนเงินต้องเป็นจำนวนเต็ม`);
    }
  });
  return errors;
}

export function createDeck(cards: readonly EventCard[], random: () => number = Math.random): DeckState {
  const errors = validateDeck(cards);
  if (errors.length) throw new RangeError(errors.join('\n'));
  return { drawPile: shuffle(cards, random), discardPile: [] };
}

export function drawCard(deck: DeckState, random: () => number = Math.random): { card: EventCard; deck: DeckState } {
  // สับกองทิ้งเฉพาะตอนกองจั่วหมด เลขก้าวซ้ำกันได้
  const reshuffle = deck.drawPile.length === 0;
  const pile = reshuffle ? shuffle(deck.discardPile, random) : deck.drawPile;
  const [card, ...drawPile] = pile;
  if (!card) throw new RangeError('Cannot draw from an empty deck.');
  const discardPile = reshuffle ? [card] : [...deck.discardPile, card];
  return { card, deck: { drawPile, discardPile } };
}
