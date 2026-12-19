import type { GameState, Player, RoundLimit, TileData, TurnState } from '../types/game.ts';
import type { ClassicContent } from './customLibrary.ts';
import { generateBoard } from './boardGenerator.ts';
import { calculateMovement } from './movement.ts';
import { createDeck, drawCard } from './deckEngine.ts';
import { sampleCards } from './sandbox.ts';
import { applyFestival, getRent, getUpgradeCost, getWinners, resolveRent, resolveDebt } from './economy.ts';

export type Direction = 'forward' | 'backward';
export interface Classic extends GameState {
  log: string[];
  afterDebt?: 'tile' | 'end';
}

const roster = [
  ['มะลิ', '#ff5267', 'pawn'],
  ['ทะเล', '#398aff', 'robot'],
  ['ใบเตย', '#16bc88', 'capsule'],
  ['มะม่วง', '#ffa624', 'duck'],
] as const;

export function createClassic(count: number, roundLimit: RoundLimit, custom: ClassicContent = {}): Classic {
  if (![2, 3, 4].includes(count)) throw new RangeError('เลือกผู้เล่น 2–4 คน');
  const players = roster.slice(0, count).map(([name, color, shape], i): Player => {
    const id = String(i);
    const character = (i === 0 && custom.character) || { id, name, color, shape };
    return {
      id,
      playerTag: 'P' + (i + 1),
      displayName: character.name,
      character,
      position: 0,
      cash: 10000,
      skipTurns: 0,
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
    log: [player.displayName + ' ' + message, ...game.log].slice(0, 40),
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
  const player = { ...current(game) };
  if (direction) {
    // เลือกจากไพ่ที่เหลือเท่านั้น เมื่อหมดจึงสับกองทิ้ง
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

function end(game: Classic): Classic {
  let i = game.players.findIndex((p) => p.id === game.currentPlayerId);
  let round = game.round;
  for (let n = 0; n < game.players.length; n++) {
    i = (i + 1) % game.players.length;
    if (i === 0) round++;
    const next = game.players[i]!;
    if (next.status === 'BANKRUPT') continue;
    const winnerIds = getWinners(game.players, game.board, round - 1, game.roundLimit);
    if (winnerIds.length) return { ...game, turn: { phase: 'GAME_OVER', winnerIds } };
    return {
      ...game,
      currentPlayerId: next.id,
      round,
      turnNumber: game.turnNumber + 1,
      turn: next.skipTurns ? { phase: 'CHOOSING_ISLAND_RELEASE' } : { phase: 'WAITING_DRAW', deadlineAt: 0 },
    };
  }
  return game;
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
    return update(next, player, { phase: 'RESOLVING_DEBT', debt }, 'ต้องจ่าย ฿' + amount);
  if (result.status === 'BANKRUPT')
    return end(update(next, { ...player, status: 'BANKRUPT' }, { phase: 'TURN_END' }, 'ล้มละลาย'));
  const paid = update(
    next,
    player,
    { phase: 'RESOLVING_TILE' },
    (creditorId ? 'จ่ายค่าเช่า ' : 'จ่ายเงิน ') + '฿' + amount,
  );
  return afterDebt === 'tile' ? land(paid) : end(paid);
}

function land(game: Classic): Classic {
  const p = current(game);
  const tile = game.board[p.position]!;
  switch (tile.kind) {
    case 'EVENT':
      return end(update(game, { ...p, hasFreeRent: true }, game.turn, 'ได้ Free Rent 1 ครั้ง'));
    case 'ISLAND':
      return end(update(game, { ...p, skipTurns: 1 }, game.turn, 'ติดเกาะ 1 เทิร์น'));
    case 'WARP':
      return { ...game, turn: { phase: 'CHOOSING_WARP' } };
    case 'FESTIVAL':
      return game.board.some((t) => t.kind === 'PROPERTY' && t.ownerId === p.id)
        ? { ...game, turn: { phase: 'CHOOSING_FESTIVAL' } }
        : end(game);
    case 'PROPERTY': {
      if (tile.ownerId && tile.ownerId !== p.id) {
        const rent = resolveRent(p, game.board);
        if (rent.status !== 'PAID') return settle(game, getRent(tile, p.id), tile.ownerId, 'end');
        const paid = update(
          credit(game, tile.ownerId, rent.payment),
          { ...p, cash: rent.cash, hasFreeRent: false },
          game.turn,
          p.hasFreeRent ? 'ใช้สิทธิ์ฟรีค่าเช่า' : 'จ่ายค่าเช่า ฿' + rent.payment,
        );
        return rent.takeoverPrice === null
          ? end(paid)
          : { ...paid, turn: { phase: 'OFFER', offer: 'takeover', cost: rent.takeoverPrice } };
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
  | { type: 'finish' | 'pass' | 'accept' | 'bankrupt' }
  | { type: 'choose'; index: number }
  | { type: 'sell'; index: number; kind: 'PROPERTY' | 'BUILDING' };

export function play(game: Classic, action: Action): Classic {
  const p = current(game);
  const turn = game.turn;
  if (action.type === 'draw') return drawClassic(game, action.direction);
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
    return delta < 0 ? settle(next, -delta, null, 'tile') : land(next);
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
  if (turn.phase === 'RESOLVING_DEBT' && action.type === 'sell')
    return settle(game, turn.debt.amount, turn.debt.creditorId, game.afterDebt ?? 'end', {
      tileIndex: action.index,
      kind: action.kind,
    });
  if (turn.phase === 'CHOOSING_ISLAND_RELEASE') {
    if (action.type === 'pass') return end(update(game, { ...p, skipTurns: 0 }, turn, 'พัก 1 เทิร์น'));
    if (action.type === 'accept' && p.cash >= 500)
      return update(
        game,
        { ...p, skipTurns: 0, cash: p.cash - 500 },
        { phase: 'WAITING_DRAW', deadlineAt: 0 },
        'ออกจากเกาะ ฿500',
      );
  }
  if (action.type === 'choose' && game.board[action.index]) {
    if (turn.phase === 'CHOOSING_WARP') {
      const moved = update(
        game,
        { ...p, position: action.index },
        turn,
        'วาร์ปไป ' + game.board[action.index]!.name,
      );
      return action.index === p.position ? end(moved) : land(moved);
    }
    if (turn.phase === 'CHOOSING_FESTIVAL')
      return end(
        update(
          { ...game, board: applyFestival(game.board, p.id, action.index) },
          p,
          turn,
          'จัดเทศกาล X2 ที่ ' + game.board[action.index]!.name,
        ),
      );
  }
  if (turn.phase === 'OFFER') {
    if (action.type === 'pass') return end(game);
    const tile = game.board[p.position]!;
    if (action.type === 'accept' && tile.kind === 'PROPERTY' && p.cash >= turn.cost) {
      const next = turn.offer === 'takeover' ? credit(game, tile.ownerId, turn.cost) : game;
      const board = [...game.board];
      board[p.position] = {
        ...tile,
        ownerId: p.id,
        rentMultiplier: turn.offer === 'upgrade' ? (tile.rentMultiplier ?? 1) : 1,
        level: turn.offer === 'upgrade' ? ([1, 2, 3, 3] as const)[tile.level] : tile.level,
      };
      return end(
        update(
          { ...next, board },
          { ...p, cash: p.cash - turn.cost },
          turn,
          offerLabels[turn.offer] + ' ' + tile.name + ' ฿' + turn.cost,
        ),
      );
    }
  }
  return game;
}
export const offerLabels = { buy: 'ซื้อ', upgrade: 'อัปเกรด', takeover: 'ซื้อต่อ' };
