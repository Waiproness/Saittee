import type { CardSteps, EventCard, GameState, Player, TileData } from '../types/legacy.ts';
import { calculateMovement, generateBoard } from './legacyBoard.ts';
import { createDeck, drawCard } from './deckEngine.ts';
import type { CustomContent } from './editorData.ts';

const roster = [
  ['มะลิ', '#fa5269'],
  ['ทะเล', '#358aff'],
  ['ใบเตย', '#29bf83'],
  ['มะม่วง', '#ffac21'],
] as const;

const events: [CardSteps, string, string][] = [
  [2, 'เพื่อนเรียก', 'แวะทักเพื่อนที่ลานกิจกรรม'],
  [3, 'ทางลัด', 'พบทางเดินลัดผ่านสวน'],
  [4, 'เลิกคลาสเร็ว', 'มีเวลาแวะหาของอร่อย'],
  [5, 'ยืมจักรยาน', 'ปั่นไปเรียนทันเวลา'],
  [6, 'วิ่งผลัด', 'รับไม้แล้ววิ่งเต็มที่'],
  [7, 'รุ่นพี่ใจดี', 'ได้ซ้อนท้ายไปเรียน'],
  [8, 'รถรางมาแล้ว', 'ขึ้นรถรางทันพอดี'],
  [9, 'ลมส่งท้าย', 'แล่นฉิวไปตามถนน'],
  [10, 'วันกีฬา', 'เร่งฝีเท้าเข้าเส้นชัย'],
  [11, 'ดาวมหาลัย', 'เพื่อนมารับไปงานชมรม'],
  [12, 'ติดปีก', 'สอบเสร็จแล้วกลับบ้านได้'],
  [-1, 'ลืมปากกา', 'ย้อนกลับไปหยิบปากกา'],
  [-2, 'ฝนตก', 'กลับไปเอาร่มที่หอ'],
  [-3, 'หลงตึก', 'กลับไปดูแผนที่อีกที'],
  [-4, 'คืนหนังสือ', 'กลับไปห้องสมุดก่อนปิด'],
  [-5, 'เปลี่ยนห้อง', 'อาจารย์ย้ายห้องเรียน'],
  [-6, 'ลืมบัตร', 'กลับไปหาบัตรนักศึกษา'],
];

export const sampleCards: EventCard[] = events.map(([steps, title, description], index) => ({
  id: String(index), steps, title, description,
}));

export interface Sandbox extends Omit<GameState, 'turn'> {
  turn: { phase: 'WAITING_FOR_DRAW' } | Extract<GameState['turn'], { phase: 'MOVING' }>;
  log: string[];
}

export function createSandbox(count: number, custom: CustomContent = {}): Sandbox {
  if (!Number.isInteger(count) || count < 2 || count > 4) throw new RangeError('Expected 2–4 players');
  const players = roster.slice(0, count).map(([name, color], index): Player => ({
    id: String(index), displayName: name, position: 0, cash: 10000,
    character: { id: String(index), name, color, shape: 'pawn' },
    skipTurns: 0, hasFreeRent: false, status: 'ACTIVE',
  }));
  if (custom.character) {
    players[0] = { ...players[0]!, displayName: custom.character.name, character: custom.character };
  }

  // วางสิ่งปลูกสร้างตัวอย่างสำหรับดูทั้งสามระดับในโหมดทดลอง
  const examples = new Map<number, 1 | 2 | 3>([[2, 1], [7, 2], [12, 3], [17, 1]] as const);
  const board: readonly TileData[] = custom.board
    ? custom.board.tiles.map((tile): TileData => tile.kind === 'PROPERTY' ? { ...tile, level: 0, ownerId: null } : tile)
    : generateBoard('campus').map((tile): TileData => {
    const level = examples.get(tile.index);
    if (tile.kind !== 'PROPERTY' || !level) return tile;
    return { ...tile, level, ownerId: players[Math.floor(tile.index / 5) % count]!.id };
  });
  return {
    players, board, deck: createDeck(custom.deck ?? sampleCards), currentPlayerId: players[0]!.id,
    turnNumber: 1, turn: { phase: 'WAITING_FOR_DRAW' }, log: [],
  };
}

export function startDraw(game: Sandbox): Sandbox {
  if (game.turn.phase !== 'WAITING_FOR_DRAW') return game;
  const { card, deck } = drawCard(game.deck);
  const player = game.players.find((item) => item.id === game.currentPlayerId)!;
  const movement = calculateMovement(player.position, card.steps);
  return { ...game, deck, turn: { phase: 'MOVING', card, movement } };
}

export function finishMove(game: Sandbox): Sandbox {
  if (game.turn.phase !== 'MOVING') return game;
  const { card, movement } = game.turn;
  const current = game.players.findIndex((item) => item.id === game.currentPlayerId);
  const player = game.players[current]!;
  const withBonus = player.cash + movement.startBonus;
  const cash = Math.max(0, withBonus + (card.moneyDelta ?? 0));
  const players = game.players.map((item) => item === player
    ? { ...item, position: movement.finalIndex, cash }
    : item);
  const direction = card.steps > 0 ? 'เดินหน้า' : 'ถอยหลัง';
  const bonus = movement.startBonus ? 'START +2,000' : 'ไม่ได้โบนัส START';
  const delta = cash - withBonus;
  const eventMoney = card.moneyDelta ? ` • เงินจากการ์ด ${delta > 0 ? '+' : ''}${delta.toLocaleString('en-US')}` : '';
  const entry = `${player.displayName} ${direction} ${Math.abs(card.steps)} ก้าว • ${bonus}${eventMoney}`;
  return {
    ...game, players, log: [entry, ...game.log.slice(0, 2)],
    currentPlayerId: players[(current + 1) % players.length]!.id,
    turn: { phase: 'WAITING_FOR_DRAW' }, turnNumber: game.turnNumber + 1,
  };
}
