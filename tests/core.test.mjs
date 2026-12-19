import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getBoardLayout, generateBoard, calculateMovement } from '../src/utils/legacyBoard.ts';
import { createDeck, drawCard, validateDeck } from '../src/utils/deckEngine.ts';
import { getRent, getTakeoverPrice, getBankSaleValue, resolveDebt } from '../src/utils/economy.ts';

const random = () => 0.25;
const cards = Array.from({ length: 10 }, (_, index) => ({
  id: String(index), title: 'Event', description: 'Move', steps: index % 2 === 0 ? 2 : -1,
}));

test('พิกัดครบ 20 จุด ระยะระหว่างช่องเท่ากัน รวมถึงจุดวนกลับ', () => {
  const layout = getBoardLayout(2);
  assert.equal(layout.length, 20);
  assert.equal(new Set(layout.map(({ position }) => position.join(','))).size, 20);
  for (const [index, cell] of layout.entries()) {
    const next = layout[(index + 1) % 20];
    assert.equal(Math.hypot(next.position[0] - cell.position[0], next.position[2] - cell.position[2]), 2);
    assert.equal(cell.position[1], 0);
  }
});

test('ทุกธีมสงวนช่องพิเศษและมีที่ดินครบสี่สี', () => {
  for (const theme of ['campus', 'gamer', 'city']) {
    const board = generateBoard(theme, random);
    assert.equal(board.length, 20);
    assert.deepEqual(board.map((tile) => tile.index), [...Array(20).keys()]);
    assert.deepEqual([0, 5, 10, 15].map((index) => board[index].kind), ['START', 'ISLAND', 'WARP', 'FREE_RENT']);
    const plots = board.filter((tile) => tile.kind === 'PROPERTY');
    for (const zone of ['green', 'blue', 'orange', 'red']) {
      assert.equal(plots.filter((tile) => tile.zone === zone).length, 4);
    }
    assert.equal(new Set(plots.map((tile) => tile.name)).size, 16);
    assert.ok(plots.every((tile) => tile.level === 0 && tile.ownerId === null && tile.price > 0));
    assert.notDeepEqual(board, generateBoard(theme, () => 0.9));
  }
});

test('จ่าย START เมื่อเดินหน้าถึงหรือผ่าน และเดินถอยหลังได้โดยไม่มีโบนัส', () => {
  assert.deepEqual(calculateMovement(19, 2), { path: [0, 1], finalIndex: 1, startBonus: 2000 });
  assert.deepEqual(calculateMovement(18, 2), { path: [19, 0], finalIndex: 0, startBonus: 2000 });
  assert.deepEqual(calculateMovement(1, -3), { path: [0, 19, 18], finalIndex: 18, startBonus: 0 });
  assert.equal(calculateMovement(0, 12).startBonus, 0);
  assert.equal(calculateMovement(0, -6).path.length, 6);
  for (const invalid of [0, 1, 13, -7, 2.5, NaN]) {
    assert.throws(() => calculateMovement(0, invalid), RangeError);
  }
});

test('สำรับยอมรับเลขก้าวซ้ำ และตรวจจำนวน ข้อความ และช่วงเดิน', () => {
  assert.deepEqual(validateDeck(cards), []);
  assert.ok(validateDeck(cards.slice(1)).length);
  assert.ok(validateDeck([{ ...cards[0], title: '  ', description: '', steps: 1 }, ...cards.slice(1)]).length >= 3);
  assert.throws(() => createDeck(cards.slice(1), random));
});

test('จั่วครบทุกใบก่อนสับกองทิ้ง และไม่แก้สำรับต้นทาง', () => {
  const original = createDeck(cards, random);
  let deck = original;
  for (let cycle = 0; cycle < 2; cycle++) {
    const ids = [];
    for (let count = 0; count < cards.length; count++) {
      const draw = drawCard(deck, random);
      ids.push(draw.card.id);
      deck = draw.deck;
      assert.equal(deck.discardPile.length, count + 1);
    }
    assert.equal(new Set(ids).size, 10);
    assert.equal(deck.drawPile.length, 0);
  }
  assert.equal(original.drawPile.length, 10);
  assert.equal(original.discardPile.length, 0);
});

test('คิดค่าเช่าและซื้อต่อจากมูลค่าที่ดิน พร้อมคืน 60% ของที่ดินและสิ่งปลูกสร้าง', () => {
  const plot = { ...generateBoard('city', random)[1], price: 1000, ownerId: 'p1', level: 2 };
  assert.equal(getRent(plot), 400);
  assert.equal(getTakeoverPrice(plot, 'p2'), 3000);
  assert.equal(getTakeoverPrice(plot, 'p2', 2), 4000);
  assert.equal(getTakeoverPrice({ ...plot, level: 3 }, 'p2'), null);
  assert.equal(getTakeoverPrice(plot, 'p1'), null);
  assert.equal(getRent(plot, 'p2', true), 0);
  assert.equal(getRent(plot, 'p1'), 0);
  assert.equal(getBankSaleValue(plot, 'BUILDING'), 300);
  assert.equal(getBankSaleValue(plot, 'PROPERTY'), 1200);
});

test('หนี้รอขายทรัพย์ จากนั้นจ่ายได้หรือล้มละลายเมื่อไม่มีทรัพย์เหลือ', () => {
  const plot = { ...generateBoard('city', random)[1], price: 1000, ownerId: 'p1', level: 0 };
  const debt = { debtorId: 'p1', creditorId: 'p2', amount: 700 };
  assert.equal(resolveDebt(debt, 100, [plot]).status, 'RESOLVING_DEBT');
  assert.throws(() => resolveDebt(debt, 100, [plot], { tileIndex: plot.index, kind: 'BUILDING' }));
  const sold = resolveDebt(debt, 100, [plot], { tileIndex: plot.index, kind: 'PROPERTY' });
  assert.equal(sold.status, 'PAID');
  assert.equal(sold.cash, 0);
  assert.equal(sold.payment, 700);
  assert.equal(sold.board[0].ownerId, null);
  assert.equal(plot.ownerId, 'p1');
  const bankrupt = resolveDebt(debt, 99, []);
  assert.equal(bankrupt.status, 'BANKRUPT');
  assert.equal(bankrupt.payment, 99);
  assert.equal(bankrupt.cash, 0);
});

test('ขายบ้านแล้วลดหนึ่งระดับและใช้สถานะล่าสุดขายที่ดินต่อได้', () => {
  const plot = { ...generateBoard('gamer', random)[1], price: 1000, ownerId: 'p1', level: 1 };
  const debt = { debtorId: 'p1', creditorId: null, amount: 1000 };
  const soldBuilding = resolveDebt(debt, 0, [plot], { tileIndex: plot.index, kind: 'BUILDING' });
  assert.equal(soldBuilding.status, 'RESOLVING_DEBT');
  assert.equal(soldBuilding.cash, 300);
  assert.equal(soldBuilding.payment, 0);
  assert.equal(soldBuilding.board[0].level, 0);
  const soldLand = resolveDebt(debt, soldBuilding.cash, soldBuilding.board, { tileIndex: plot.index, kind: 'PROPERTY' });
  assert.equal(soldLand.status, 'BANKRUPT');
  assert.equal(soldLand.payment, 900);
  assert.equal(soldLand.board[0].ownerId, null);
});
