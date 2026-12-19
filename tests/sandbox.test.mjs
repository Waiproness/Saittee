import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSandbox, startDraw, finishMove } from '../src/utils/sandbox.ts';

test('ทุกตำแหน่งและทุกค่าก้าวบนกระดานเดินถูกทิศและรับโบนัสตามเงื่อนไข', () => {
  const game = createSandbox(2);
  const steps = game.deck.drawPile.map((card) => card.steps);
  assert.deepEqual(steps.sort((a,b) => a-b), [-6,-5,-4,-3,-2,-1,2,3,4,5,6,7,8,9,10,11,12]);
  for (let position = 0; position < 20; position++) {
    for (const card of game.deck.drawPile) {
      const drawn = startDraw({
        ...game,
        players: [{ ...game.players[0], position }, game.players[1]],
        deck: { drawPile: [card], discardPile: [] },
      });
      const { path } = drawn.turn.movement;
      assert.equal(path.length, Math.abs(card.steps));
      let index = position;
      for (const next of path) {
        index += Math.sign(card.steps);
        if (index === 20) index = 0;
        if (index === -1) index = 19;
        assert.equal(next, index);
      }
      const result = finishMove(drawn);
      assert.equal(result.players[0].position, index);
      const bonus = position + card.steps >= 20 ? 2000 : 0;
      assert.equal(result.players[0].cash, game.players[0].cash + bonus);
    }
  }
});

test('จั่วทีละใบ จ่ายโบนัสครั้งเดียวแล้วส่งเทิร์นให้ผู้เล่นถัดไป', () => {
  for (const count of [2, 3, 4]) {
    const game = createSandbox(count);
    assert.equal(game.players.length, count);
    assert.ok(game.deck.drawPile.length >= 12);
    for (const [position, steps, end, bonus] of [[19, 3, 2, 2000], [1, -3, 18, 0], [2, -2, 0, 0]]) {
      const player = game.players[0];
      const state = {
        ...game,
        players: [{ ...player, position }, ...game.players.slice(1)],
        deck: { ...game.deck, drawPile: [{ ...game.deck.drawPile[0], steps }, ...game.deck.drawPile.slice(1)] },
      };
      const drawn = startDraw(state);
      assert.equal(startDraw(drawn), drawn);
      assert.equal(drawn.deck.discardPile.length, 1);
      const next = finishMove(drawn);
      assert.equal(next.players[0].position, end);
      assert.equal(next.players[0].cash, player.cash + bonus);
      assert.equal(next.currentPlayerId, game.players[1].id);
      assert.equal(finishMove(next), next);
    }
  }
});
