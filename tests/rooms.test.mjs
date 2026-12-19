import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createClassic } from '../src/utils/classicSandbox.ts';
import { makeClassicBoard } from '../src/utils/editorData.ts';
import { advance, join, migrate, timeout } from '../worker/src/roomEngine.ts';

function setup(steps = 3) {
  const deck = Array.from({ length: 10 }, (_, i) => ({
    id: String(i),
    steps,
    title: 'Test',
    description: 'test',
  }));
  const game = createClassic(2, 15, { board: makeClassicBoard('campus'), deck });
  return {
    game_state: game,
    host_id: '0',
    member_ids: ['0', '1'],
    version: 1,
    status: 'PLAYING',
    deadline: new Date(30000).toISOString(),
  };
}
function act(room, type, args = {}) {
  return advance(room, room.game_state.currentPlayerId, { type, version: room.version, ...args }, 0);
}

test('D1 migration is repeatable and keeps card constraints', () => {
  const db = new DatabaseSync(':memory:');
  try {
    const schema = readFileSync('worker/schema.sql', 'utf8');
    db.exec(schema);
    db.exec(schema);
    db.exec(
      "INSERT INTO profiles(id,player_tag,display_name,session_hash) VALUES('p','tag','name','hash'); INSERT INTO event_decks(id,owner_id,name) VALUES('d','p','deck')",
    );
    const add = db.prepare(
      "INSERT INTO event_cards(id,deck_id,steps,title,description) VALUES(?,'d',?,'t','d')",
    );
    for (const n of [-7, 0, 1, 13, 2.5]) assert.throws(() => add.run(String(n), n));
    for (const n of [-6, -1, 2, 12]) add.run(String(n), n);
    db.exec('DELETE FROM event_decks');
    assert.equal(db.prepare('SELECT count(*) AS n FROM event_cards').get().n, 0);
  } finally {
    db.close();
  }
});

test('room rejects duplicate draws, forged purchases, late commands and non-members', () => {
  const room = setup();
  assert.throws(() => advance(room, '1', { type: 'DRAW_CARD', version: 1 }, 0));
  assert.throws(() => advance(room, '0', { type: 'DRAW_CARD', version: 1 }, 30000));
  assert.throws(() => join(room, { id: '2' }, {}));
  const moving = act(room, 'USE_HELPER', { direction: 'forward' });
  assert.equal(moving.game_state.players[0].helperUsesLeft, 2);
  assert.throws(() => act(moving, 'DRAW_CARD', { version: 1 }));
  const offer = act(moving, 'LAND');
  assert.throws(() => act(offer, 'TAKEOVER_PROPERTY'));
  const bought = act(offer, 'BUY_PROPERTY');
  assert.throws(() => act(bought, 'BUY_PROPERTY', { version: offer.version }));
  const paid = act(act(bought, 'DRAW_CARD'), 'LAND');
  assert.equal(paid.game_state.turn.offer, 'takeover');
  const taken = act(paid, 'TAKEOVER_PROPERTY');
  assert.equal(taken.game_state.board[3].ownerId, '1');
  assert.equal(taken.game_state.round, 2);
});

test('deadline and host migration are independent, reconnect keeps the same seat', () => {
  const room = setup(-2);
  const next = migrate(room, ['1']);
  assert.equal(next.host_id, '1');
  assert.equal(next.deadline, room.deadline);
  assert.equal(join(next, { id: '0' }), next);
  const moving = timeout(next, 30000);
  assert.equal(moving.game_state.turn.phase, 'MOVING');
  const auto = timeout(moving, Date.parse(moving.deadline));
  assert.equal(auto.game_state.players[0].position, 30);
  assert.equal(auto.game_state.players[0].cash, 10000);
  assert.equal(auto.game_state.currentPlayerId, '1');
  assert.equal(auto.game_state.deck.discardPile.length, 1);
  assert.equal(auto.game_state.turn.phase, 'WAITING_DRAW');
});

test('debt can be paid by selling buildings and properties or declaring bankruptcy', () => {
  const room = setup();
  const game = room.game_state;
  game.players[0].cash = 50;
  Object.assign(game.board[3], { ownerId: '0', level: 1, price: 600 });
  game.deck.drawPile[0].moneyDelta = -300;
  const debt = act(act(room, 'DRAW_CARD'), 'LAND');
  assert.equal(debt.game_state.turn.phase, 'RESOLVING_DEBT');
  assert.throws(() => act(debt, 'SELL_ASSET_FOR_DEBT', { index: 1, kind: 'PROPERTY' }));
  const partial = act(debt, 'SELL_ASSET_FOR_DEBT', { index: 3, kind: 'BUILDING' });
  assert.equal(partial.game_state.players[0].cash, 230);
  const paid = act(partial, 'SELL_ASSET_FOR_DEBT', { index: 3, kind: 'PROPERTY' });
  assert.equal(paid.game_state.players[0].cash, 290);
  assert.equal(timeout(debt, 30000).game_state.players[0].cash, 290);
  const bankrupt = act(debt, 'DECLARE_BANKRUPT');
  assert.equal(bankrupt.game_state.players[0].status, 'BANKRUPT');
  assert.deepEqual(bankrupt.game_state.turn.winnerIds, ['1']);
});
