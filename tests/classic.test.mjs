import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getBoardLayout } from '../src/utils/boardLayout.ts';
import { generateBoard } from '../src/utils/boardGenerator.ts';
import { calculateMovement } from '../src/utils/movement.ts';
import { createDeck, drawCard, validateDeck } from '../src/utils/deckEngine.ts';
import * as economy from '../src/utils/economy.ts';

test('v2 • กระดาน 32 ช่องวนตามเข็มนาฬิกา มุมละ 8 ก้าว', () => {
  const layout = getBoardLayout(2);
  assert.equal(layout.length, 32);
  assert.deepEqual(
    [0, 8, 16, 24].map((i) => layout[i].position),
    [
      [8, 0, 8],
      [-8, 0, 8],
      [-8, 0, -8],
      [8, 0, -8],
    ],
  );
  assert.equal(new Set(layout.map((t) => t.position.join(','))).size, 32);
  for (const [i, tile] of layout.entries()) {
    const [x, y, z] = tile.position;
    const [nx, , nz] = layout[(i + 1) % 32].position;
    assert.equal(tile.index, i);
    assert.equal(y, 0);
    assert.equal(Math.max(Math.abs(x), Math.abs(z)), 8);
    assert.equal(Math.hypot(nx - x, nz - z), 2);
  }
});

test('v2 • ทุกธีมมีที่ดิน 20 แปลง 8 สี และช่องพิเศษตรงตำแหน่ง', () => {
  const special = {
    0: 'START',
    8: 'ISLAND',
    16: 'FESTIVAL',
    24: 'WARP',
    4: 'CHANCE',
    12: 'CHANCE',
    20: 'CHANCE',
    28: 'CHANCE',
    2: 'MINIGAME',
    18: 'MINIGAME',
    10: 'EVENT',
    26: 'EVENT',
  };
  for (const theme of ['campus', 'gamer', 'city']) {
    const board = generateBoard(theme, () => 0.25);
    assert.equal(board.length, 32);
    for (const [i, tile] of board.entries()) {
      assert.equal(tile.index, i);
      assert.equal(tile.kind, special[i] ?? 'PROPERTY');
    }
    assert.equal(board[0].reward, 2000);
    assert.equal(board[8].skipTurns, 1);
    assert.equal(board[8].releaseFee, 500);
    const plots = board.filter((t) => t.kind === 'PROPERTY');
    assert.equal(plots.length, 20);
    for (const [field, count] of [
      ['name', 20],
      ['zone', 8],
      ['color', 8],
    ]) {
      assert.equal(new Set(plots.map((t) => t[field])).size, count);
    }
    assert.ok(
      plots.every((t) => t.ownerId === null && t.level === 0 && t.price > 0 && t.rentMultiplier === 1),
    );
    assert.notDeepEqual(
      board,
      generateBoard(theme, () => 0.8),
    );
  }
});

test('v2 • ตรวจครบ 544 เส้นทาง รวมถอยหลังถึงและข้าม START', () => {
  for (let pos = 0; pos < 32; pos++) {
    for (const steps of [-6, -5, -4, -3, -2, -1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const path = Array.from(
        { length: Math.abs(steps) },
        (_, i) => (32 + pos + (i + 1) * Math.sign(steps)) % 32,
      );
      assert.deepEqual(calculateMovement(pos, steps), {
        path,
        finalIndex: path.at(-1),
        startBonus: pos + steps >= 32 ? 2000 : 0,
      });
    }
  }
  for (const pos of [-1, 32, 2.5]) assert.throws(() => calculateMovement(pos, 2), RangeError);
});

test('v2 • ไพ่ก้าวซ้ำกันครบสิบใบ สับใหม่หลังหมดกองเท่านั้น', () => {
  const cards = Array.from({ length: 10 }, (_, i) => ({
    id: String(i),
    title: 'กลับ',
    description: 'ถอยหนึ่งช่อง',
    steps: -1,
    moneyDelta: -300,
  }));
  assert.ok(validateDeck([{ ...cards[0], moneyDelta: NaN }, ...cards.slice(1)]).length);
  let deck = createDeck(cards, () => 0);
  for (let i = 0; i < 10; i++) deck = drawCard(deck, () => assert.fail('สับก่อนหมดกอง')).deck;
  assert.equal(deck.discardPile.length, 10);
  const next = drawCard(deck, () => 0.25);
  assert.equal(next.deck.drawPile.length, 9);
  assert.deepEqual(next.deck.discardPile, [next.card]);
});

test('v2 • เทศกาลคูณค่าเช่าเฉพาะที่ตนเองเลือก ขายคืนล้างบัฟ', () => {
  const board = generateBoard('city');
  board[1] = { ...board[1], ownerId: 'A', price: 1000, level: 2 };
  board[3] = { ...board[3], ownerId: 'A', rent: 123, level: 1 };
  board[5] = { ...board[5], ownerId: 'B' };
  for (const i of [0, 5, 6, 32]) assert.throws(() => economy.applyFestival(board, 'A', i), RangeError);
  const first = economy.applyFestival(board, 'A', 1);
  assert.equal(economy.getRent(board[1], 'B'), 400);
  assert.equal(economy.getRent(first[1], 'B'), 800);
  assert.equal(economy.getRent(first[1], 'A'), 0);
  assert.equal(economy.getTakeoverPrice(first[1], 'B'), 3000);
  assert.equal(economy.getBankSaleValue(first[1], 'PROPERTY'), 1200);
  const second = economy.applyFestival(first, 'A', 3);
  assert.equal(economy.getRent(second[1], 'B'), 400);
  assert.equal(economy.getRent(second[3], 'B'), 492);
  const debt = { debtorId: 'A', creditorId: 'B', amount: 1200 };
  const result = economy.resolveDebt(debt, 0, first, { tileIndex: 1, kind: 'PROPERTY' });
  assert.equal(result.status, 'PAID');
  assert.equal(result.board[1].rentMultiplier, 1);
  assert.equal(first[1].ownerId, 'A');
});

test('v2 • หักค่าเช่า X2 ก่อนเสนอซื้อต่อ และงดเสนอเมื่อยังติดหนี้หรือเป็นแลนด์มาร์ก', () => {
  const board = generateBoard('city');
  board[1] = { ...board[1], ownerId: 'A', price: 1000, rentMultiplier: 2 };
  board[3] = { ...board[3], ownerId: 'B', price: 1000 };
  const visitor = { id: 'B', position: 1, cash: 1699 };
  const paid = economy.resolveRent(visitor, board);
  assert.equal(paid.payment, 200);
  assert.equal(paid.cash, 1499);
  assert.equal(paid.takeoverPrice, null);
  assert.equal(economy.resolveRent({ ...visitor, cash: 1700 }, board).takeoverPrice, 1500);
  const debt = economy.resolveRent({ ...visitor, cash: 50 }, board);
  assert.equal(debt.status, 'RESOLVING_DEBT');
  assert.equal(debt.takeoverPrice, null);
  assert.deepEqual(debt.debt, { debtorId: 'B', creditorId: 'A', amount: 200 });
  const sold = economy.resolveRent({ ...visitor, cash: debt.cash }, debt.board, 1.5, {
    tileIndex: 3,
    kind: 'PROPERTY',
  });
  assert.equal(sold.status, 'PAID');
  assert.equal(sold.cash, 450);
  assert.equal(sold.debt, null);
  assert.equal(sold.takeoverPrice, null);
  board[1] = { ...board[1], level: 3 };
  const landmark = economy.resolveRent({ ...visitor, cash: 10000 }, board);
  assert.equal(landmark.payment, 1600);
  assert.equal(landmark.takeoverPrice, null);
});

test('v2 • ชนะเมื่อเหลือคนเดียวหรือจบรอบที่กำหนดโดยนับเงินและที่ดิน', () => {
  const board = generateBoard('campus');
  board[1] = { ...board[1], ownerId: 'A', price: 1000, level: 2 };
  const players = [
    { id: 'A', cash: 0, status: 'ACTIVE' },
    { id: 'B', cash: 1800, status: 'ACTIVE' },
  ];
  for (const limit of [15, 20]) {
    assert.deepEqual(economy.getWinners(players, board, limit - 1, limit), []);
    assert.deepEqual(economy.getWinners(players, board, limit, limit), ['A']);
    assert.deepEqual(economy.getWinners([players[0], { ...players[1], cash: 2000 }], board, limit, limit), [
      'A',
      'B',
    ]);
    assert.deepEqual(
      economy.getWinners([{ ...players[0], status: 'BANKRUPT' }, players[1]], board, 1, limit),
      ['B'],
    );
  }
});

test('EVENT grants one rent waiver without removing the takeover offer', async () => {
  const { createClassic, play } = await import('../src/utils/classicSandbox.ts');
  const game = createClassic(2, 15);
  const land = (g, finalIndex) =>
    play(
      {
        ...g,
        currentPlayerId: '0',
        turn: {
          phase: 'MOVING',
          card: { steps: 2 },
          movement: { finalIndex, startBonus: 0 },
        },
      },
      { type: 'finish' },
    );
  const rest = land(game, 10);
  assert.equal(rest.players[0].hasFreeRent, true);
  const free = land(rest, 13);
  assert.equal(free.players[0].hasFreeRent, false);
  assert.equal(free.players[0].cash, 10000);
  assert.equal(free.turn.offer, 'takeover');
  const paid = land(free, 13);
  assert.equal(paid.players[0].cash, 10000 - economy.getRent(game.board[13]));
});
