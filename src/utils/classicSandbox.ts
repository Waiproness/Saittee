import type {
  BuildingLevel,
  CardSteps,
  ChanceCard,
  ChanceEffect,
  DeckState,
  DiceRoll,
  EventCard,
  GameSpeed,
  GameState,
  Player,
  RoundLimit,
  TileData,
  TurnState,
} from '../types/game.ts';
import type { ClassicContent } from './customLibrary.ts';
import { generateBoard } from './boardGenerator.ts';
import { calculateMovement } from './movement.ts';
import { createDeck, drawCard } from './deckEngine.ts';
import { sampleCards } from './sandbox.ts';
import {
  applyFestival,
  getLevelCost,
  getNetWorth,
  getRent,
  getSpecialVictory,
  getTakeoverPrice,
  getUpgradeCost,
  getWinners,
  resolveDebt,
  resolveRent,
} from './economy.ts';
import { shuffle } from './shuffle.ts';

export type Direction = 'forward' | 'backward';
export type DiceParity = 'odd' | 'even';
export type CoinSide = 'heads' | 'tails';
type DieFace = 1 | 2 | 3 | 4 | 5 | 6;

export const GAME_SPEEDS: readonly GameSpeed[] = [0.25, 0.5, 0.75, 1, 1.5, 2];
export function isGameSpeed(value: unknown): value is GameSpeed {
  return typeof value === 'number' && GAME_SPEEDS.includes(value as GameSpeed);
}

export const PAWN_COLORS = [
  '#ff5267',
  '#398aff',
  '#16bc88',
  '#ffa624',
  '#9b5de5',
  '#00bbf9',
  '#f15bb5',
  '#8ac926',
] as const;

export function pickUniquePawnColor(
  used: readonly string[],
  random: () => number = Math.random,
): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  const available = PAWN_COLORS.filter((c) => !taken.has(c.toLowerCase()));
  const pool = available.length ? available : PAWN_COLORS;
  return pool[Math.floor(random() * pool.length)]!;
}

export interface Classic extends GameState {
  log: string[];
  afterDebt?: 'tile' | 'end';
  lastLanded?: { tileIndex: number; playerId: string; seq: number };
}

export const CHANCE_CARDS: readonly ChanceCard[] = [
  { id: 'ANGEL_SHIELD', title: 'การ์ดนางฟ้า 👼', description: 'เก็บไว้กดป้องกันค่าเช่าเมื่อตกเมืองคนอื่น 1 ครั้ง', tone: 'good' },
  { id: 'LOTTERY', title: 'ถูกรางวัลใหญ่ 🎉', description: 'รับเงินรางวัลพิเศษ +฿2,000 ทันที', tone: 'good' },
  { id: 'DIVIDEND', title: 'ปันผลรอบวง 💰', description: 'เก็บเงินจากผู้เล่นทุกคนที่ยังอยู่ คนละ ฿500', tone: 'good' },
  { id: 'GO_START', title: 'ตั๋วด่วนไป START ✈️', description: 'วาร์ปไปช่อง START รับ +฿2,000 และสิทธิ์อัปเกรดเมือง', tone: 'good' },
  { id: 'FREE_WARP', title: 'ประตูมิติพิเศษ 🌀', description: 'เลือกวาร์ปไปยังช่องใดก็ได้บนกระดานทันที', tone: 'good' },
  { id: 'FREE_FESTIVAL', title: 'เจ้าภาพงานเทศกาล 🎊', description: 'เลือกเมืองตัวเองจัดเทศกาลคูณค่าเช่า (หรือรับ ฿1,000)', tone: 'good' },
  { id: 'PROPERTY_TAX', title: 'สรรพากรตรวจทรัพย์ 🏛️', description: 'จ่ายภาษีทรัพย์สิน 10% ของมูลค่าที่ดินรวม (ขั้นต่ำ ฿400)', tone: 'bad' },
  { id: 'REPAIR_TAX', title: 'พายุเข้าซ่อมบำรุง ⛈️', description: 'จ่ายค่าซ่อมตามจำนวนที่ดินและระดับอาคาร (ขั้นต่ำ ฿300)', tone: 'bad' },
  { id: 'SHIPWRECK', title: 'เรืออับปาง! 🏝️', description: 'ถูกพัดไปติดเกาะร้าง 3 เทิร์นทันที', tone: 'bad' },
  { id: 'CHARITY', title: 'บริจาคช่วยเพื่อน 🤝', description: 'มอบเงินช่วยเหลือ ฿600 ให้ผู้เล่นที่มีทรัพย์สินน้อยที่สุด', tone: 'bad' },
];

const ODD_DICE: readonly [DieFace, DieFace][] = [];
const EVEN_DICE: readonly [DieFace, DieFace][] = [];
for (let a = 1 as DieFace; a <= 6; a = (a + 1) as DieFace) {
  for (let b = 1 as DieFace; b <= 6; b = (b + 1) as DieFace) {
    ((a + b) % 2 ? (ODD_DICE as [DieFace, DieFace][]) : (EVEN_DICE as [DieFace, DieFace][])).push([a, b]);
  }
}

export function rollDicePair(parity?: DiceParity, fixed?: readonly [DieFace, DieFace]): DiceRoll {
  let d1: DieFace;
  let d2: DieFace;
  if (fixed) {
    [d1, d2] = fixed;
  } else if (parity) {
    const pool = parity === 'odd' ? ODD_DICE : EVEN_DICE;
    [d1, d2] = pool[Math.floor(Math.random() * pool.length)]!;
  } else {
    d1 = (1 + Math.floor(Math.random() * 6)) as DieFace;
    d2 = (1 + Math.floor(Math.random() * 6)) as DieFace;
  }
  return { d1, d2, isDouble: d1 === d2 };
}

const roster = [
  ['มะลิ', '#ff5267', 'pawn'],
  ['ทะเล', '#398aff', 'robot'],
  ['ใบเตย', '#16bc88', 'capsule'],
  ['มะม่วง', '#ffa624', 'duck'],
] as const;

export function createClassic(count: number, roundLimit: RoundLimit, custom: ClassicContent = {}): Classic {
  if (![2, 3, 4].includes(count)) throw new RangeError('เลือกผู้เล่น 2–4 คน');
  const colors = shuffle(PAWN_COLORS, Math.random);
  const players = roster.slice(0, count).map(([name], i): Player => {
    const id = String(i);
    const character = { id, name, color: colors[i]!, shape: 'pawn' as const };
    return {
      id,
      playerTag: 'P' + (i + 1),
      displayName: character.name,
      character,
      position: 0,
      cash: 10000,
      skipTurns: 0,
      shields: 0,
      doublesCount: 0,
      helperUsesLeft: 3,
      status: 'ACTIVE',
    };
  });
  const examples = [5, 13, 21, 29];
  const board = custom.board
    ? custom.board.tiles.map(
        (tile): TileData =>
          tile.kind === 'PROPERTY' ? { ...tile, ownerId: null, level: 0, rentMultiplier: 1 } : tile,
      )
    : generateBoard('campus').map((tile): TileData => {
        if (tile.kind !== 'PROPERTY') return tile;
        const i = examples.indexOf(tile.index);
        if (i < 0) return tile;
        return {
          ...tile,
          ownerId: players[i % count]!.id,
          level: ([1, 2, 3, 1] as const)[i]!,
          rentMultiplier: i === 1 ? 2 : 1,
        };
      });
  return {
    board,
    players,
    round: 1,
    roundLimit,
    currentPlayerId: '0',
    turnNumber: 1,
    speed: 1,
    turn: { phase: 'WAITING_DRAW', deadlineAt: 0 },
    deck: createDeck(custom.deck ?? sampleCards),
    log: [],
  };
}

export function current(game: Pick<GameState, 'players' | 'currentPlayerId'>): Player {
  return game.players.find((p) => p.id === game.currentPlayerId)!;
}

function update(game: Classic, player: Player, turn: TurnState, message: string): Classic {
  return {
    ...game,
    turn,
    players: game.players.map((p) => (p.id === player.id ? player : p)),
    log: [player.displayName + ' ' + message, ...game.log].slice(0, 50),
  };
}

export function canChoose(
  game: Pick<GameState, 'players' | 'currentPlayerId' | 'deck'>,
  direction: Direction,
): boolean {
  const { drawPile, discardPile } = game.deck;
  return (
    current(game).helperUsesLeft > 0 &&
    (drawPile.length ? drawPile : discardPile).some((card) => card.steps > 0 === (direction === 'forward'))
  );
}

export function drawClassic(game: Classic, direction?: Direction): Classic {
  if (game.turn.phase !== 'WAITING_DRAW' || (direction && !canChoose(game, direction))) return game;
  let deck = game.deck;
  const player = { ...current(game), doublesCount: 0 };
  if (direction) {
    if (!deck.drawPile.length) deck = createDeck(deck.discardPile);
    const pile = [...deck.drawPile];
    const index = pile.findIndex((card) => card.steps > 0 === (direction === 'forward'));
    pile.unshift(...pile.splice(index, 1));
    deck = { ...deck, drawPile: pile };
    player.helperUsesLeft = ([0, 0, 1, 2] as const)[player.helperUsesLeft];
  }
  const draw = drawCard(deck);
  const movement = calculateMovement(player.position, draw.card.steps);
  return update(
    { ...game, deck: draw.deck },
    player,
    { phase: 'MOVING', card: draw.card, movement },
    'จั่ว ' + draw.card.title + ' ' + (draw.card.steps > 0 ? '+' : '') + draw.card.steps + ' ก้าว',
  );
}

function pickCardForSteps(
  deck: DeckState,
  steps: CardSteps,
  dice: DiceRoll,
  escape = false,
): { card: EventCard; deck: DeckState } {
  if (!deck.drawPile.length && deck.discardPile.length) {
    deck = { drawPile: shuffle(deck.discardPile, Math.random), discardPile: [] };
  }
  const drawIdx = deck.drawPile.findIndex((c) => c.steps === steps);
  if (drawIdx >= 0) {
    const drawPile = [...deck.drawPile];
    const [card] = drawPile.splice(drawIdx, 1);
    return { card: card!, deck: { drawPile, discardPile: [...deck.discardPile, card!] } };
  }
  return {
    card: {
      id: (escape ? 'dice-escape-' : 'dice-') + steps,
      steps,
      title: escape
        ? `เบิ้ล ${dice.d1}+${dice.d2} หลุดเกาะ!`
        : dice.isDouble
          ? `เบิ้ล ${dice.d1}+${dice.d2}!`
          : `เดินหน้า ${steps} ก้าว`,
      description: escape
        ? `ทอยเบิ้ลหนีเกาะฟรี เดินต่อ ${steps} ก้าว`
        : dice.isDouble
          ? `เดิน ${steps} ก้าว • จบตานี้ได้ทอยต่อ!`
          : `ผลจากลูกเต๋า ${dice.d1} + ${dice.d2}`,
    },
    deck,
  };
}

export function rollClassic(
  game: Classic,
  parity?: DiceParity,
  fixed?: readonly [DieFace, DieFace],
): Classic {
  const p = current(game);
  if (game.turn.phase === 'CHOOSING_ISLAND_RELEASE') {
    const dice = rollDicePair(undefined, fixed);
    const sum = (dice.d1 + dice.d2) as CardSteps;
    if (dice.isDouble) {
      const movement = calculateMovement(p.position, sum);
      const { card, deck } = pickCardForSteps(game.deck, sum, dice, true);
      return update(
        { ...game, deck },
        { ...p, skipTurns: 0, doublesCount: 0 },
        { phase: 'MOVING', card, movement, dice },
        `🎲 ทอยเบิ้ล ${dice.d1}+${dice.d2} หลุดเกาะฟรี! • การ์ด: ${card.title}`,
      );
    }
    const left = Math.max(0, p.skipTurns - 1);
    return end(
      update(
        game,
        { ...p, skipTurns: left, doublesCount: 0 },
        game.turn,
        `🎲 ทอย ${dice.d1}+${dice.d2} ไม่เบิ้ล • ${left ? `ติดเกาะเหลือ ${left} เทิร์น` : 'พ้นโทษเกาะร้างรอบหน้า'}`,
      ),
      true,
    );
  }
  if (game.turn.phase !== 'WAITING_DRAW' || (parity && p.helperUsesLeft <= 0)) return game;
  const dice = rollDicePair(parity, fixed);
  const sum = (dice.d1 + dice.d2) as CardSteps;
  const helperUsesLeft = parity ? ([0, 0, 1, 2] as const)[p.helperUsesLeft] : p.helperUsesLeft;
  const doubles = dice.isDouble ? (p.doublesCount ?? 0) + 1 : 0;
  if (doubles >= 3) {
    const bumped = {
      ...game,
      lastLanded: { tileIndex: 8, playerId: p.id, seq: (game.lastLanded?.seq ?? 0) + 1 },
    };
    return end(
      update(
        bumped,
        { ...p, position: 8, skipTurns: 3, doublesCount: 0, helperUsesLeft },
        game.turn,
        `🎲 ทอยเบิ้ล ${dice.d1}+${dice.d2} ครบ 3 ครั้งติด! บินเข้าเกาะร้างทันที`,
      ),
      true,
    );
  }
  const movement = calculateMovement(p.position, sum);
  const { card, deck } = pickCardForSteps(game.deck, sum, dice);
  return update(
    { ...game, deck },
    { ...p, doublesCount: doubles, helperUsesLeft },
    { phase: 'MOVING', card, movement, dice },
    `🎲 ทอยเต๋า ${dice.d1}+${dice.d2} = ${sum} • การ์ด: ${card.title}${dice.isDouble ? ` (เบิ้ล ×${doubles}!)` : ''}`,
  );
}

function end(game: Classic, forceNext = false): Classic {
  const special = getSpecialVictory(game.players, game.board);
  if (special) return { ...game, turn: { phase: 'GAME_OVER', winnerIds: special.winnerIds, reason: special.reason } };
  const active = game.players.filter((p) => p.status === 'ACTIVE');
  if (active.length <= 1)
    return { ...game, turn: { phase: 'GAME_OVER', winnerIds: active.map((p) => p.id), reason: 'BANKRUPT' } };

  const curr = current(game);
  if (!forceNext && curr.status === 'ACTIVE' && !curr.skipTurns && (curr.doublesCount ?? 0) > 0) {
    return {
      ...game,
      turnNumber: game.turnNumber + 1,
      turn: { phase: 'WAITING_DRAW', deadlineAt: 0 },
      log: [curr.displayName + ' 🎲 ได้ทอยต่อจากแต้มเบิ้ล!', ...game.log].slice(0, 50),
    };
  }

  const cleanPlayers =
    (curr.doublesCount ?? 0) > 0
      ? game.players.map((p) => (p.id === curr.id ? { ...p, doublesCount: 0 } : p))
      : game.players;
  const base = cleanPlayers === game.players ? game : { ...game, players: cleanPlayers };

  let i = base.players.findIndex((p) => p.id === base.currentPlayerId);
  let round = base.round;
  for (let n = 0; n < base.players.length; n++) {
    i = (i + 1) % base.players.length;
    if (i === 0) round++;
    const next = base.players[i]!;
    if (next.status === 'BANKRUPT') continue;
    const winnerIds = getWinners(base.players, base.board, round - 1, base.roundLimit);
    if (winnerIds.length) return { ...base, turn: { phase: 'GAME_OVER', winnerIds, reason: 'ROUNDS' } };
    return {
      ...base,
      currentPlayerId: next.id,
      round,
      turnNumber: base.turnNumber + 1,
      turn: next.skipTurns ? { phase: 'CHOOSING_ISLAND_RELEASE' } : { phase: 'WAITING_DRAW', deadlineAt: 0 },
    };
  }
  return base;
}

function credit(game: Classic, id: string | null, amount: number): Classic {
  return { ...game, players: game.players.map((p) => (p.id === id ? { ...p, cash: p.cash + amount } : p)) };
}

function settle(
  game: Classic,
  amount: number,
  creditorId: string | null,
  afterDebt: 'tile' | 'end',
  sale?: { tileIndex: number; kind: 'BUILDING' | 'PROPERTY' },
): Classic {
  const p = current(game);
  const debt = { debtorId: p.id, creditorId, amount };
  const result = resolveDebt(debt, p.cash, game.board, sale);
  const player = { ...p, cash: result.cash };
  const next = credit({ ...game, board: result.board, afterDebt }, creditorId, result.payment);
  if (result.status === 'RESOLVING_DEBT')
    return update(next, player, { phase: 'RESOLVING_DEBT', debt }, 'ต้องจ่าย ฿' + amount.toLocaleString('en-US'));
  if (result.status === 'BANKRUPT')
    return end(
      update(next, { ...player, status: 'BANKRUPT', doublesCount: 0 }, { phase: 'TURN_END' }, '💸 ล้มละลาย!'),
      true,
    );
  const ownerName = creditorId ? game.players.find((x) => x.id === creditorId)?.displayName : null;
  const paid = update(
    next,
    player,
    { phase: 'RESOLVING_TILE' },
    (ownerName ? `💸 จ่ายค่าเช่าให้ ${ownerName} ` : '💸 จ่ายเงิน ') + '฿' + amount.toLocaleString('en-US'),
  );
  return afterDebt === 'tile' ? land(paid) : end(paid);
}

function takeoverDeniedNote(tile: TileData, buyerId: string): string {
  if (tile.kind !== 'PROPERTY') return '';
  if (tile.level === 3) return ' • 🏰 แลนด์มาร์ก ซื้อต่อไม่ได้';
  const need = getTakeoverPrice(tile, buyerId);
  return need !== null ? ` • ซื้อต่อไม่ได้ (ต้องใช้ ฿${need.toLocaleString('en-US')})` : '';
}

function payPropertyRent(game: Classic): Classic {
  const p = current(game);
  const tile = game.board[p.position]!;
  if (tile.kind !== 'PROPERTY' || !tile.ownerId || tile.ownerId === p.id) return end(game);
  const rent = resolveRent(p, game.board);
  if (rent.status !== 'PAID') return settle(game, getRent(tile, p.id, false, game.board), tile.ownerId, 'end');
  const ownerName = game.players.find((x) => x.id === tile.ownerId)?.displayName ?? 'เจ้าของที่ดิน';
  const denied = rent.takeoverPrice === null ? takeoverDeniedNote(tile, p.id) : '';
  const paid = update(
    credit(game, tile.ownerId, rent.payment),
    { ...p, cash: rent.cash, hasFreeRent: false },
    game.turn,
    (p.hasFreeRent
      ? `🛡️ ใช้สิทธิ์ฟรีค่าเช่าที่ ${tile.name}`
      : `💸 จ่ายค่าเช่า ${tile.name} ให้ ${ownerName} ฿${rent.payment.toLocaleString('en-US')}`) + denied,
  );
  return rent.takeoverPrice === null
    ? end(paid)
    : { ...paid, turn: { phase: 'OFFER', offer: 'takeover', cost: rent.takeoverPrice } };
}

function upgradableOnStart(game: Classic, p: Player) {
  return game.board.filter(
    (t) => t.kind === 'PROPERTY' && t.ownerId === p.id && t.level < 3 && (getUpgradeCost(t) ?? Infinity) <= p.cash,
  );
}

function applyChance(game: Classic, card: ChanceCard): Classic {
  const p = current(game);
  switch (card.id) {
    case 'ANGEL_SHIELD':
      return end(
        update(game, { ...p, shields: (p.shields ?? 0) + 1 }, game.turn, '👼 ได้รับการ์ดนางฟ้าเก็บติดตัว 1 ใบ'),
      );
    case 'LOTTERY':
      return end(update(game, { ...p, cash: p.cash + 2000 }, game.turn, '🎉 ถูกรางวัลใหญ่ +฿2,000'));
    case 'DIVIDEND': {
      let collected = 0;
      const players = game.players.map((other) => {
        if (other.id === p.id || other.status !== 'ACTIVE') return other;
        const pay = Math.min(500, other.cash);
        collected += pay;
        return { ...other, cash: other.cash - pay };
      });
      const updated = players.map((x) => (x.id === p.id ? { ...x, cash: x.cash + collected } : x));
      return end(
        update(
          { ...game, players: updated },
          updated.find((x) => x.id === p.id)!,
          game.turn,
          `💰 เก็บปันผลรอบวง +฿${collected.toLocaleString('en-US')}`,
        ),
      );
    }
    case 'GO_START': {
      const moved = update(
        game,
        { ...p, position: 0, cash: p.cash + 2000 },
        { phase: 'RESOLVING_TILE' },
        '✈️ บินด่วนไปช่อง START +฿2,000',
      );
      return land(moved);
    }
    case 'FREE_WARP':
      return { ...game, turn: { phase: 'CHOOSING_WARP' } };
    case 'FREE_FESTIVAL':
      return game.board.some((t) => t.kind === 'PROPERTY' && t.ownerId === p.id)
        ? { ...game, turn: { phase: 'CHOOSING_FESTIVAL' } }
        : end(update(game, { ...p, cash: p.cash + 1000 }, game.turn, '🎊 ยังไม่มีเมือง รับโบนัสเทศกาล +฿1,000'));
    case 'PROPERTY_TAX': {
      const assetVal = getNetWorth(p, game.board) - p.cash;
      const tax = Math.max(400, Math.ceil(assetVal * 0.1));
      return settle(game, tax, null, 'end');
    }
    case 'REPAIR_TAX': {
      const units = game.board.reduce(
        (sum, t) => (t.kind === 'PROPERTY' && t.ownerId === p.id ? sum + t.level + 1 : sum),
        0,
      );
      return settle(game, Math.max(300, units * 250), null, 'end');
    }
    case 'SHIPWRECK': {
      const bumped = {
        ...game,
        lastLanded: { tileIndex: 8, playerId: p.id, seq: (game.lastLanded?.seq ?? 0) + 1 },
      };
      return end(
        update(bumped, { ...p, position: 8, skipTurns: 3, doublesCount: 0 }, game.turn, '🏝️ เรืออับปาง! ติดเกาะร้าง 3 เทิร์น'),
        true,
      );
    }
    case 'CHARITY': {
      const others = game.players.filter((x) => x.id !== p.id && x.status === 'ACTIVE');
      if (!others.length) return end(game);
      const poorest = others.reduce((a, b) => (getNetWorth(a, game.board) <= getNetWorth(b, game.board) ? a : b));
      return settle(game, 600, poorest.id, 'end');
    }
  }
}

function land(game: Classic, chanceId?: ChanceEffect): Classic {
  const p = current(game);
  const tile = game.board[p.position]!;
  game = {
    ...game,
    lastLanded: { tileIndex: tile.index, playerId: p.id, seq: (game.lastLanded?.seq ?? 0) + 1 },
  };
  switch (tile.kind) {
    case 'START':
      return upgradableOnStart(game, p).length
        ? { ...game, turn: { phase: 'CHOOSING_START_BUILD' } }
        : end(game);
    case 'EVENT':
      return end(update(game, { ...p, hasFreeRent: true }, game.turn, '🛡️ ได้สิทธิ์ Free Rent 1 ครั้ง'));
    case 'ISLAND':
      return end(
        update(game, { ...p, skipTurns: 3, doublesCount: 0 }, game.turn, '🏝️ ติดเกาะร้าง 3 เทิร์น'),
        true,
      );
    case 'WARP':
      return { ...game, turn: { phase: 'CHOOSING_WARP' } };
    case 'FESTIVAL':
      return game.board.some((t) => t.kind === 'PROPERTY' && t.ownerId === p.id)
        ? { ...game, turn: { phase: 'CHOOSING_FESTIVAL' } }
        : end(game);
    case 'CHANCE': {
      const card =
        (chanceId && CHANCE_CARDS.find((c) => c.id === chanceId)) ||
        CHANCE_CARDS[Math.floor(Math.random() * CHANCE_CARDS.length)]!;
      return update(game, p, { phase: 'CHANCE', card }, '❓ เปิดการ์ดดวง: ' + card.title);
    }
    case 'MINIGAME':
      return update(game, p, { phase: 'MINIGAME', round: 1, pot: 0 }, '🎮 เข้าสู่มินิเกมทายเหรียญ!');
    case 'PROPERTY': {
      if (tile.ownerId && tile.ownerId !== p.id) {
        const rentAmt = getRent(tile, p.id, p.hasFreeRent, game.board);
        if (rentAmt > 0 && (p.shields ?? 0) > 0) {
          return { ...game, turn: { phase: 'CHOOSING_SHIELD', rent: rentAmt, ownerId: tile.ownerId } };
        }
        return payPropertyRent(game);
      }
      const cost = tile.ownerId ? getUpgradeCost(tile) : tile.price;
      return cost === null || cost > p.cash
        ? end(game)
        : { ...game, turn: { phase: 'OFFER', offer: tile.ownerId ? 'upgrade' : 'buy', cost } };
    }
    default:
      return end(game);
  }
}

export type Action =
  | { type: 'draw'; direction?: Direction }
  | { type: 'roll'; parity?: DiceParity; dice?: readonly [DieFace, DieFace] }
  | { type: 'speed'; speed: GameSpeed }
  | { type: 'finish'; chanceId?: ChanceEffect }
  | { type: 'pass' | 'bankrupt' }
  | { type: 'accept'; level?: BuildingLevel }
  | { type: 'guess'; pick: CoinSide; result?: CoinSide }
  | { type: 'choose'; index: number }
  | { type: 'sell'; index: number; kind: 'PROPERTY' | 'BUILDING' };

export function play(game: Classic, action: Action): Classic {
  if (action.type === 'speed') return isGameSpeed(action.speed) ? { ...game, speed: action.speed } : game;
  const p = current(game);
  const turn = game.turn;
  if (action.type === 'draw') return drawClassic(game, action.direction);
  if (action.type === 'roll') return rollClassic(game, action.parity, action.dice);
  if (turn.phase === 'MOVING' && action.type === 'finish') {
    const { movement, card } = turn;
    const delta = card.moneyDelta ?? 0;
    const player = {
      ...p,
      position: movement.finalIndex,
      cash: p.cash + movement.startBonus + Math.max(delta, 0),
    };
    const next = update(
      game,
      player,
      { phase: 'RESOLVING_TILE' },
      'ไปช่อง ' +
        player.position +
        ' ' +
        game.board[player.position]!.name +
        (movement.startBonus ? ' • ผ่าน START +฿2,000' : ' • โบนัส START ฿0') +
        (delta ? ' • การ์ด ฿' + delta : ''),
    );
    return delta < 0 ? settle(next, -delta, null, 'tile') : land(next, action.chanceId);
  }
  if (turn.phase === 'CHANCE' && (action.type === 'accept' || action.type === 'pass')) {
    return applyChance(game, turn.card);
  }
  if (turn.phase === 'MINIGAME') {
    if (action.type === 'accept' || action.type === 'pass') {
      return end(
        turn.pot > 0
          ? update(game, { ...p, cash: p.cash + turn.pot }, turn, `💰 รับรางวัลมินิเกม +฿${turn.pot.toLocaleString('en-US')}`)
          : game,
      );
    }
    if (action.type === 'guess') {
      const flip: CoinSide = action.result ?? (Math.random() < 0.5 ? 'heads' : 'tails');
      const label = flip === 'heads' ? 'หัว' : 'ก้อย';
      if (flip !== action.pick) {
        return end(update(game, p, turn, `🪙 เหรียญออก${label} • ทายผิด อดเงินรางวัล`));
      }
      const nextPot = ([800, 1600, 3200] as const)[turn.round - 1]!;
      if (turn.round === 3) {
        return end(
          update(
            game,
            { ...p, cash: p.cash + nextPot },
            turn,
            `🪙 เหรียญออก${label} • แจ็กพอตแตก 3 รอบติด! +฿${nextPot.toLocaleString('en-US')}`,
          ),
        );
      }
      return update(
        game,
        p,
        { phase: 'MINIGAME', round: (turn.round + 1) as 2 | 3, pot: nextPot, lastFlip: flip, won: true },
        `🪙 เหรียญออก${label} ถูกต้อง! สะสม ฿${nextPot.toLocaleString('en-US')}`,
      );
    }
  }
  if (turn.phase === 'CHOOSING_SHIELD') {
    if (action.type === 'accept' && (p.shields ?? 0) > 0) {
      const tile = game.board[p.position]!;
      const takeover = resolveRent({ ...p, hasFreeRent: true }, game.board).takeoverPrice;
      const denied = takeover === null ? takeoverDeniedNote(tile, p.id) : '';
      const shielded = update(
        game,
        { ...p, shields: (p.shields ?? 1) - 1 },
        turn,
        `👼 ใช้การ์ดนางฟ้าป้องกันค่าเช่า ฿${turn.rent.toLocaleString('en-US')} ที่ ${tile.name}!${denied}`,
      );
      return takeover === null
        ? end(shielded)
        : { ...shielded, turn: { phase: 'OFFER', offer: 'takeover', cost: takeover } };
    }
    if (action.type === 'pass') return payPropertyRent(game);
  }
  if (turn.phase === 'CHOOSING_START_BUILD') {
    if (action.type === 'pass') return end(game);
    if (action.type === 'choose') {
      const tile = game.board[action.index];
      const cost = tile?.kind === 'PROPERTY' && tile.ownerId === p.id ? getUpgradeCost(tile) : null;
      if (tile?.kind === 'PROPERTY' && cost !== null && cost <= p.cash) {
        const nextLevel = ([1, 2, 3, 3] as const)[tile.level];
        const board = [...game.board];
        board[tile.index] = { ...tile, level: nextLevel };
        return end(
          update(
            { ...game, board },
            { ...p, cash: p.cash - cost },
            turn,
            `🌟 โบนัสช่อง START อัปเกรด ${tile.name} เป็น Lv.${nextLevel} (฿${cost.toLocaleString('en-US')})`,
          ),
        );
      }
    }
  }
  if (turn.phase === 'RESOLVING_DEBT' && action.type === 'bankrupt') {
    const board = game.board.map(
      (tile): TileData =>
        tile.kind === 'PROPERTY' && tile.ownerId === p.id
          ? { ...tile, ownerId: null, level: 0, rentMultiplier: 1 }
          : tile,
    );
    return settle({ ...game, board }, turn.debt.amount, turn.debt.creditorId, 'end');
  }
  if (turn.phase === 'CHOOSING_FESTIVAL' && action.type === 'pass') return end(game);
  if (turn.phase === 'RESOLVING_DEBT' && action.type === 'sell') {
    const tile = game.board[action.index];
    if (
      !tile ||
      tile.kind !== 'PROPERTY' ||
      tile.ownerId !== p.id ||
      (action.kind === 'BUILDING' && tile.level === 0)
    ) {
      return game;
    }
    return settle(game, turn.debt.amount, turn.debt.creditorId, game.afterDebt ?? 'end', {
      tileIndex: action.index,
      kind: action.kind,
    });
  }
  if (turn.phase === 'CHOOSING_ISLAND_RELEASE') {
    if (action.type === 'pass') {
      const left = Math.max(0, p.skipTurns - 1);
      return end(
        update(
          game,
          { ...p, skipTurns: left, doublesCount: 0 },
          turn,
          left ? `🏝️ พักบนเกาะ • เหลือ ${left} เทิร์น` : '🏝️ ครบกำหนดพักบนเกาะ',
        ),
        true,
      );
    }
    if (action.type === 'accept' && p.cash >= 500)
      return update(
        game,
        { ...p, skipTurns: 0, cash: p.cash - 500 },
        { phase: 'WAITING_DRAW', deadlineAt: 0 },
        '🚤 จ่าย ฿500 ออกจากเกาะร้าง',
      );
  }
  if (action.type === 'choose' && game.board[action.index]) {
    if (turn.phase === 'CHOOSING_WARP') {
      const moved = update(
        game,
        { ...p, position: action.index },
        turn,
        '🌀 วาร์ปไป ' + game.board[action.index]!.name,
      );
      return action.index === p.position ? end(moved) : land(moved);
    }
    if (turn.phase === 'CHOOSING_FESTIVAL') {
      const targetTile = game.board[action.index];
      if (!targetTile || targetTile.kind !== 'PROPERTY' || targetTile.ownerId !== p.id) return game;
      const nextBoard = applyFestival(game.board, p.id, action.index);
      const target = nextBoard[action.index]!;
      const mult = target.kind === 'PROPERTY' ? target.rentMultiplier : 2;
      return end(
        update(
          { ...game, board: nextBoard },
          p,
          turn,
          `🎊 จัดเทศกาล X${mult} ที่ ${target.name}`,
        ),
      );
    }
  }
  if (turn.phase === 'OFFER') {
    if (action.type === 'pass') return end(game);
    const tile = game.board[p.position]!;
    if (action.type === 'accept' && tile.kind === 'PROPERTY') {
      const defaultLevel: BuildingLevel =
        turn.offer === 'upgrade' ? ([1, 2, 3, 3] as const)[tile.level] : tile.level;
      let targetLevel = action.level ?? defaultLevel;
      let totalCost = turn.cost;
      if (action.level !== undefined) {
        if (turn.offer === 'buy' && action.level <= 2) {
          targetLevel = action.level;
          totalCost = getLevelCost(tile, targetLevel);
        } else if (turn.offer === 'upgrade' && action.level > tile.level && action.level <= 3) {
          targetLevel = action.level;
          totalCost = getLevelCost(tile, targetLevel);
        } else if (turn.offer === 'takeover' && action.level === 3 && tile.level < 3) {
          targetLevel = 3;
          totalCost = getLevelCost(tile, 3, turn.cost);
        } else {
          return game;
        }
      }
      if (p.cash < totalCost) return game;
      const next = turn.offer === 'takeover' ? credit(game, tile.ownerId, turn.cost) : game;
      const board = [...game.board];
      board[p.position] = {
        ...tile,
        ownerId: p.id,
        rentMultiplier: turn.offer === 'upgrade' ? (tile.rentMultiplier ?? 1) : 1,
        level: targetLevel,
      };
      const levelNote = targetLevel === 3 ? ' (แลนด์มาร์ก!)' : targetLevel > 0 ? ` (Lv.${targetLevel})` : '';
      return end(
        update(
          { ...next, board },
          { ...p, cash: p.cash - totalCost },
          turn,
          `${offerLabels[turn.offer]} ${tile.name}${levelNote} ฿${totalCost.toLocaleString('en-US')}`,
        ),
      );
    }
  }
  return game;
}
export const offerLabels = { buy: 'ซื้อ', upgrade: 'อัปเกรด', takeover: 'ซื้อต่อ' };
