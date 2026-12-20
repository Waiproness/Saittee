import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClassic, play } from '../src/utils/classicSandbox.ts';
import { importClassicBoard, makeClassicBoard } from '../src/utils/editorData.ts';
import { sampleCards } from '../src/utils/sandbox.ts';
import * as economy from '../src/utils/economy.ts';
import { advance, timeout } from '../worker/src/roomEngine.ts';

function freshGame() {
  return createClassic(2, 15, { board: makeClassicBoard('campus') });
}

test('dice cards only return from discard after the draw pile is empty', () => {
  const game = freshGame();
  const used = { id: 'used', title: 'Bonus', description: 'Pay once', steps: 3, moneyDelta: 100 };
  const remaining = { id: 'remaining', title: 'Other', description: 'Other roll', steps: 4 };
  const roll = (deck) => play({ ...game, deck }, { type: 'roll', dice: [1, 2] });
  const waiting = roll({ drawPile: [remaining], discardPile: [used] });
  assert.notEqual(waiting.turn.card.id, used.id);
  assert.equal(waiting.turn.movement.finalIndex, 3);
  assert.deepEqual(waiting.deck.discardPile, [used]);
  const reshuffled = roll({ drawPile: [], discardPile: [used, remaining] });
  assert.equal(reshuffled.turn.card.id, used.id);
  assert.deepEqual(reshuffled.deck.drawPile, [remaining]);
  assert.deepEqual(reshuffled.deck.discardPile, [used]);
});

test('ลูกเต๋า 2d6 • เบิ้ลได้ทอยต่อ เบิ้ลครบ 3 ครั้งติดส่งเกาะร้าง 3 เทิร์น และทอยเบิ้ลหนีเกาะฟรี', () => {
  let g = freshGame();
  // เบิ้ลครั้งที่ 1 (1+1 = 2 -> ช่อง 2 MINIGAME, กดข้ามแล้วต้องได้ทอยต่อคนเดิม!)
  g = play(g, { type: 'roll', dice: [1, 1] });
  assert.equal(g.turn.phase, 'MOVING');
  assert.deepEqual(g.turn.dice, { d1: 1, d2: 1, isDouble: true });
  g = play(g, { type: 'finish' });
  assert.equal(g.turn.phase, 'MINIGAME');
  g = play(g, { type: 'pass' });
  assert.equal(g.currentPlayerId, '0');
  assert.equal(g.players[0].doublesCount, 1);

  // เบิ้ลครั้งที่ 2 (4+4 = 8 -> ช่อง 10 EVENT, ได้ Free Rent และยังได้ทอยต่อ!)
  g = play(g, { type: 'roll', dice: [4, 4] });
  g = play(g, { type: 'finish' });
  assert.equal(g.currentPlayerId, '0');
  assert.equal(g.players[0].doublesCount, 2);

  // เบิ้ลครั้งที่ 3 ติด -> บินเข้าเกาะร้างทันที (ช่อง 8, skipTurns = 3) และส่งเทิร์นให้ผู้เล่น 1
  g = play(g, { type: 'roll', dice: [3, 3] });
  assert.equal(g.players[0].position, 8);
  assert.equal(g.players[0].skipTurns, 3);
  assert.equal(g.currentPlayerId, '1');

  // ผู้เล่น 1 เล่นจบตา (1+2 = 3 -> ช่อง 3, ผ่าน) กลับมาหาผู้เล่น 0 บนเกาะ
  g = play(play(play(g, { type: 'roll', dice: [1, 2] }), { type: 'finish' }), { type: 'pass' });
  assert.equal(g.currentPlayerId, '0');
  assert.equal(g.turn.phase, 'CHOOSING_ISLAND_RELEASE');

  // ทอยไม่เบิ้ลบนเกาะ -> ลดเหลือ 2 เทิร์นและส่งตา
  const failEscape = play(g, { type: 'roll', dice: [2, 5] });
  assert.equal(failEscape.players[0].skipTurns, 2);
  assert.equal(failEscape.currentPlayerId, '1');

  // ทอยเบิ้ลบนเกาะ -> หลุดเกาะฟรีและเดินต่อทันที!
  const escaped = play(g, { type: 'roll', dice: [2, 2] });
  assert.equal(escaped.turn.phase, 'MOVING');
  assert.equal(escaped.players[0].skipTurns, 0);
  assert.equal(escaped.turn.movement.finalIndex, 12);
});

test('ตัวช่วยเต๋า คี่/คู่ • หักตัวช่วยและออกแต้มตรงคี่หรือคู่เสมอ', () => {
  const g = freshGame();
  for (let i = 0; i < 10; i++) {
    const odd = play(g, { type: 'roll', parity: 'odd' });
    assert.equal((odd.turn.dice.d1 + odd.turn.dice.d2) % 2, 1);
    assert.equal(odd.players[0].helperUsesLeft, 2);
    const even = play(g, { type: 'roll', parity: 'even' });
    assert.equal((even.turn.dice.d1 + even.turn.dice.d2) % 2, 0);
  }
});

test('ช่อง CHANCE และการ์ดนางฟ้า • เก็บไว้กดใช้ป้องกันค่าเช่าเองได้ และช่อง MINIGAME คูณ 3 รอบ', () => {
  let g = freshGame();
  // เดินเข้าช่อง 4 (CHANCE) เปิดได้ ANGEL_SHIELD
  g = play(g, { type: 'roll', dice: [1, 3] });
  g = play(g, { type: 'finish', chanceId: 'ANGEL_SHIELD' });
  assert.equal(g.turn.phase, 'CHANCE');
  g = play(g, { type: 'accept' });
  assert.equal(g.players[0].shields, 1);

  // ให้ผู้เล่น 1 เป็นเจ้าของช่อง 5 Lv.1 แล้วผู้เล่น 0 ตกช่อง 5 -> ต้องถาม CHOOSING_SHIELD
  const tile5 = { ...g.board[5], ownerId: '1', level: 1 };
  const board = g.board.map((t, idx) => (idx === 5 ? tile5 : t));
  let onEnemy = {
    ...g,
    board,
    currentPlayerId: '0',
    players: g.players.map((p, i) => (i === 0 ? { ...p, position: 3 } : p)),
  };
  onEnemy = play(play(onEnemy, { type: 'roll', dice: [1, 1] }), { type: 'finish' });
  assert.equal(onEnemy.turn.phase, 'CHOOSING_SHIELD');
  const usedShield = play(onEnemy, { type: 'accept' });
  assert.equal(usedShield.players[0].shields, 0);
  assert.equal(usedShield.players[0].cash, 10000);
  assert.equal(usedShield.turn.phase, 'OFFER');

  // ทดสอบ MINIGAME ช่อง 2 ชนะ 3 รอบรวดรับ ฿3,200
  let mg = freshGame();
  mg = play(play(mg, { type: 'roll', dice: [1, 1] }), { type: 'finish' });
  assert.equal(mg.turn.phase, 'MINIGAME');
  mg = play(mg, { type: 'guess', pick: 'heads', result: 'heads' });
  assert.equal(mg.turn.pot, 800);
  mg = play(mg, { type: 'guess', pick: 'tails', result: 'tails' });
  assert.equal(mg.turn.pot, 1600);
  mg = play(mg, { type: 'guess', pick: 'heads', result: 'heads' });
  assert.equal(mg.players[0].cash, 13200);
});

test('โบนัสครบสี X2 • เทศกาลสะสม X4 • ซื้อบ้านหลายระดับ • ซื้อต่อสร้างแลนด์มาร์ก • ชนะพิเศษ 3 สี & ยกแถว', () => {
  let g = freshGame();
  // ซื้อช่อง 1 รวดเดียวเป็น Lv.2
  g = play(play(g, { type: 'roll', dice: [1, 2] }), { type: 'finish' }); // index 3 (green)
  g = play(g, { type: 'accept', level: 2 });
  assert.equal(g.board[3].level, 2);
  assert.equal(g.board[3].ownerId, '0');

  // ถ้าผู้เล่น 0 ถือช่อง 1 ด้วย (ครบสี green: ช่อง 1 และ 3) ค่าเช่าต้องคูณ 2!
  const singleRent = economy.getRent(g.board[3], '1', false, g.board);
  const fullGreenBoard = g.board.map((t) => (t.index === 1 ? { ...t, ownerId: '0' } : t));
  assert.equal(economy.getRent(fullGreenBoard[3], '1', false, fullGreenBoard), singleRent * 2);

  // จัดเทศกาลซ้ำช่องเดิมสะสมเป็น X4
  const fest1 = economy.applyFestival(fullGreenBoard, '0', 3);
  const fest2 = economy.applyFestival(fest1, '0', 3);
  assert.equal(fest2[3].rentMultiplier, 4);

  // ซื้อต่อ + สร้างแลนด์มาร์กทันที (level: 3)
  let tk = {
    ...g,
    currentPlayerId: '1',
    players: g.players.map((p, i) => (i === 1 ? { ...p, position: 1, cash: 20000 } : p)),
  };
  tk = play(play(tk, { type: 'roll', dice: [1, 1] }), { type: 'finish' }); // ตกช่อง 3 ของผู้เล่น 0
  assert.equal(tk.turn.phase, 'OFFER');
  assert.equal(tk.turn.offer, 'takeover');
  tk = play(tk, { type: 'accept', level: 3 });
  assert.equal(tk.board[3].ownerId, '1');
  assert.equal(tk.board[3].level, 3);

  // Triple Color Victory: ถือครบ 3 โซนสีคนละด้าน (green, blue, pink) -> ชนะ TRIPLE_COLOR ทันที
  const twoColorBoard = g.board.map((t) =>
    t.kind === 'PROPERTY' && (t.zone === 'green' || t.zone === 'blue') ? { ...t, ownerId: '0' } : t,
  );
  assert.ok(economy.getVictoryWarnings(g.players, twoColorBoard).some((w) => w.includes('ครบ 2 สี')));
  const threeColorBoard = twoColorBoard.map((t) =>
    t.kind === 'PROPERTY' && t.zone === 'pink' ? { ...t, ownerId: '0' } : t,
  );
  assert.deepEqual(economy.getSpecialVictory(g.players, threeColorBoard), {
    winnerIds: ['0'],
    reason: 'TRIPLE_COLOR',
  });

  // Line Victory: ถือครบทุกแปลงในด้านแรก (index 0..7 -> ช่อง 1,3,5,6,7)
  const lineBoard = g.board.map((t) =>
    t.kind === 'PROPERTY' && t.index < 8 ? { ...t, ownerId: '1' } : t,
  );
  assert.deepEqual(economy.getSpecialVictory(g.players, lineBoard), {
    winnerIds: ['1'],
    reason: 'LINE_MONOPOLY',
  });
});

test('Online RoomEngine • รองรับ ROLL_DICE และ timeout อัตโนมัติบน CHANCE / MINIGAME', () => {
  let room = {
    room_code: '123456',
    room_name: 'Test',
    board_id: null,
    deck_id: null,
    host_id: '0',
    member_ids: ['0', '1'],
    max_players: 2,
    turn_limit: 15,
    version: 1,
    status: 'PLAYING',
    deadline: new Date(30000).toISOString(),
    game_state: freshGame(),
  };
  room = advance(room, '0', { type: 'ROLL_DICE', parity: 'even', version: room.version }, 1000);
  assert.equal(room.game_state.turn.phase, 'MOVING');
  assert.equal((room.game_state.turn.dice.d1 + room.game_state.turn.dice.d2) % 2, 0);

  // ทดสอบ timeout ตอนค้างอยู่หน้า MINIGAME ต้องรับเงินสะสมแล้วส่งเทิร์นต่อได้ไม่ค้าง
  const inMinigame = {
    ...room,
    game_state: {
      ...room.game_state,
      turn: { phase: 'MINIGAME', round: 2, pot: 800, lastFlip: 'heads', won: true },
    },
  };
  const resolved = timeout(inMinigame, 50000);
  assert.equal(resolved.game_state.players[0].cash, 10800);
  assert.equal(resolved.game_state.turn.phase, 'WAITING_DRAW');
});

test('ทอยลูกเต๋า 2 ลูก • เปิดการ์ดเหตุการณ์ตรงตามแต้มที่ได้จริง + ใช้ moneyDelta ของการ์ด', () => {
  const g = freshGame();
  // แต้ม 3+4 = 7 ต้องดึงการ์ด 'รุ่นพี่ใจดี' (steps = 7) จากสำรับ
  const r7 = play(g, { type: 'roll', dice: [3, 4] });
  assert.equal(r7.turn.phase, 'MOVING');
  assert.equal(r7.turn.card.steps, 7);
  assert.equal(r7.turn.card.title, 'รุ่นพี่ใจดี');

  // ทดสอบการ์ดในสำรับที่มี moneyDelta เมื่อทอยได้แต้มตรงกัน
  const customDeck = g.deck.drawPile.map((c) => (c.steps === 5 ? { ...c, title: 'โบนัสพิเศษ', moneyDelta: 777 } : c));
  const r5 = play({ ...g, deck: { drawPile: customDeck, discardPile: [] } }, { type: 'roll', dice: [2, 3] });
  assert.equal(r5.turn.card.title, 'โบนัสพิเศษ');
  const landed = play(r5, { type: 'finish' });
  assert.equal(landed.players[0].cash, 10777);
});

test('ลำดับเทิร์น 4 ผู้เล่นตอนทอยหนีเกาะไม่เบิ้ล • ต้องเดินหน้าไปผู้เล่นถัดไปเสมอ ไม่ย้อนกลับ', () => {
  const base = createClassic(4, 15, { board: makeClassicBoard('campus') });
  for (const idx of [0, 1, 2, 3]) {
    const id = String(idx);
    const expectedNext = String((idx + 1) % 4);
    const onIsland = {
      ...base,
      currentPlayerId: id,
      players: base.players.map((p) => (p.id === id ? { ...p, position: 8, skipTurns: 3 } : p)),
      turn: { phase: 'CHOOSING_ISLAND_RELEASE' },
    };
    const failed = play(onIsland, { type: 'roll', dice: [2, 5] });
    assert.equal(failed.currentPlayerId, expectedNext);
    assert.equal(failed.players[idx].skipTurns, 2);
  }
});

test('SET_SPEED • เฉพาะหัวหน้าห้องปรับความเร็วได้ทั้งตอนรอและระหว่างเกม ผู้เล่นอื่นต้องถูกปฏิเสธ', () => {
  let room = {
    room_code: '654321',
    room_name: 'Speed Room',
    board_id: null,
    deck_id: null,
    host_id: '0',
    member_ids: ['0', '1'],
    max_players: 2,
    turn_limit: 15,
    version: 1,
    status: 'PLAYING',
    deadline: new Date(30000).toISOString(),
    game_state: { ...freshGame(), currentPlayerId: '1' },
  };
  // ผู้เล่น 1 (ไม่ใช่ host) ปรับความเร็วไม่ได้
  assert.throws(() => advance(room, '1', { type: 'SET_SPEED', speed: 2, version: room.version }, 1000));
  // ผู้เล่น 0 (host) ปรับได้แม้ไม่ใช่เทิร์นตัวเอง (รองรับ 0.25, 0.5, 0.75, 1, 1.5, 2)
  for (const speed of [0.25, 0.5, 0.75, 1, 1.5, 2]) {
    room = advance(room, '0', { type: 'SET_SPEED', speed, version: room.version }, 1000);
    assert.equal(room.game_state.speed, speed);
  }
  assert.throws(() => advance(room, '0', { type: 'SET_SPEED', speed: 5, version: room.version }, 1000));
  assert.throws(() => advance(room, '0', { type: 'SET_SPEED', speed: 0, version: room.version }, 1000));

  // ที่ความเร็ว 0.25x เวลา MOVING deadline ต้องขยายรองรับอนิเมชันไม่ให้ตัดเทิร์นก่อนถึง
  room = advance(room, '0', { type: 'SET_SPEED', speed: 2, version: room.version }, 1000);
  let moving = advance(room, '1', { type: 'ROLL_DICE', version: room.version }, 1000);
  assert.equal(moving.game_state.turn.phase, 'MOVING');
  const fastDeadline = Date.parse(moving.deadline);
  // ลดความเร็วเป็น 0.25x กลางทางต้องขยาย deadline ตาม
  moving = advance(moving, '0', { type: 'SET_SPEED', speed: 0.25, version: moving.version }, 1500);
  assert.ok(Date.parse(moving.deadline) > fastDeadline);
  assert.ok(Date.parse(moving.deadline) - 1500 > 15000);
});

test('แจ้งเตือนเมื่อซื้อต่อไม่ได้, ป้องกัน index ผิดใน play(), อัปเดต lastLanded เมื่อถูกส่งเข้าเกาะ และสุ่มสีไม่ซ้ำ', () => {
  const g = freshGame();
  assert.equal(new Set(g.players.map((p) => p.character.color)).size, g.players.length);

  // แลนด์มาร์ก Lv.3 ซื้อต่อไม่ได้ + แจ้งเหตุผลใน log
  let lm = {
    ...g,
    board: g.board.map((t) => (t.index === 3 ? { ...t, ownerId: '1', level: 3 } : t)),
  };
  lm = play(play(lm, { type: 'roll', dice: [1, 2] }), { type: 'finish' });
  assert.equal(lm.turn.phase, 'WAITING_DRAW');
  assert.ok(lm.log.some((entry) => entry.includes('แลนด์มาร์ก ซื้อต่อไม่ได้')));

  // เงินหลังจ่ายค่าเช่าไม่พอซื้อต่อ + แจ้งจำนวนเงินที่ต้องการใน log
  let poor = {
    ...g,
    players: g.players.map((p) => (p.id === '0' ? { ...p, cash: 500 } : p)),
    board: g.board.map((t) => (t.index === 3 ? { ...t, ownerId: '1', level: 0, price: 600 } : t)),
  };
  poor = play(play(poor, { type: 'roll', dice: [1, 2] }), { type: 'finish' });
  assert.equal(poor.turn.phase, 'WAITING_DRAW');
  assert.ok(poor.log.some((entry) => entry.includes('ซื้อต่อไม่ได้ (ต้องใช้ ฿900)')));

  // คำสั่งผิด index ใน CHOOSING_FESTIVAL และ RESOLVING_DEBT ต้องคืน state เดิมไม่โยน error
  const fest = { ...g, turn: { phase: 'CHOOSING_FESTIVAL' } };
  assert.equal(play(fest, { type: 'choose', index: 3 }), fest);
  const debt = {
    ...g,
    turn: { phase: 'RESOLVING_DEBT', debt: { debtorId: '0', creditorId: null, amount: 500 } },
  };
  assert.equal(play(debt, { type: 'sell', index: 3, kind: 'BUILDING' }), debt);

  // เบิ้ล 3 ครั้งติดส่งเข้าเกาะต้องอัปเดต lastLanded เป็นช่อง 8
  const tripled = play(
    { ...g, players: g.players.map((p) => (p.id === '0' ? { ...p, doublesCount: 2 } : p)) },
    { type: 'roll', dice: [3, 3] },
  );
  assert.equal(tripled.lastLanded?.tileIndex, 8);
});

test('สถานที่รองรับ description + imageUrl, บันทึก lastLanded เมื่อเหยียบ และ sampleCards ไม่มีถอยหลัง', () => {
  // sampleCards ต้องมีเฉพาะการ์ดเดินหน้า +2 ถึง +12 (11 ใบ) ไม่มีถอยหลัง
  assert.equal(sampleCards.length, 11);
  assert.ok(sampleCards.every((c) => c.steps >= 2 && c.steps <= 12));

  // description + imageUrl ผ่าน parseClassicBoard / importClassicBoard ครบ
  const board = makeClassicBoard('campus');
  board.tiles[3] = {
    ...board.tiles[3],
    description: 'ศูนย์รวมร้านอร่อยประจำมหาวิทยาลัย',
    imageUrl: 'https://example.com/food.webp',
  };
  const parsed = importClassicBoard(JSON.parse(JSON.stringify(board)));
  assert.equal(parsed.tiles[3].description, 'ศูนย์รวมร้านอร่อยประจำมหาวิทยาลัย');
  assert.equal(parsed.tiles[3].imageUrl, 'https://example.com/food.webp');

  // เมื่อเดินเหยียบช่อง 3 ต้องบันทึก lastLanded เพื่อแสดงป๊อปอัพฝั่งขวา
  let g = createClassic(2, 15, { board: parsed });
  g = play(play(g, { type: 'roll', dice: [1, 2] }), { type: 'finish' });
  assert.equal(g.lastLanded?.tileIndex, 3);
  assert.equal(g.lastLanded?.playerId, '0');
  assert.equal(g.board[3].description, 'ศูนย์รวมร้านอร่อยประจำมหาวิทยาลัย');
});
