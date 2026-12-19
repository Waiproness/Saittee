import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClassic, play, current } from '../src/utils/classicSandbox.ts';

test('Sandbox v2 เดินผ่าน START ทั้งสองทิศ จบครั้งเดียว แยกตัวช่วยรายคน', () => {
  for (const count of [2, 3, 4]) {
    const game = createClassic(count, 15);
    assert.equal(game.players.length, count);
    assert.equal(game.board.length, 32);
    for (const [position, steps, bonus] of [
      [1, -2, 0],
      [2, -2, 0],
      [31, 2, 2000],
      [30, 2, 2000],
    ]) {
      const first = { ...current(game), position };
      const start = {
        ...game,
        players: [first, ...game.players.slice(1)],
        deck: { drawPile: [{ ...game.deck.drawPile[0], steps }], discardPile: [] },
      };
      const drawn = play(start, { type: 'draw', direction: steps > 0 ? 'forward' : 'backward' });
      assert.equal(play(drawn, { type: 'draw' }), drawn);
      const landed = play(drawn, { type: 'finish' });
      assert.equal(landed.players[0].position, (position + steps + 32) % 32);
      assert.equal(landed.players[0].cash, 10000 + bonus);
      assert.equal(landed.players[0].helperUsesLeft, 2);
      assert.equal(landed.players[1].helperUsesLeft, 3);
      assert.equal(play(landed, { type: 'finish' }), landed);
    }
    const exhausted = { ...game, players: [{ ...current(game), helperUsesLeft: 0 }, ...game.players.slice(1)] };
    assert.equal(play(exhausted, { type: 'draw', direction: 'forward' }), exhausted);
    assert.equal(play(exhausted, { type: 'draw' }).turn.phase, 'MOVING');
  }
});
