import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeClassicBoard, importClassicBoard, makeBoard } from '../src/utils/editorData.ts';
import { createClassic, play } from '../src/utils/classicSandbox.ts';

test('กระดาน Studio 32 ช่อง round-trip JSON และอยู่ index เดิมใน Sandbox', () => {
  const board = makeClassicBoard('city');
  board.tiles[16] = { ...board.tiles[16], name: 'Festival QA', imageUrl: 'https://example.com/festival.png' };
  board.tiles[31] = { ...board.tiles[31], name: 'Last QA', zone: 'teal', color: '#119991', price: 120, rent: 0 };
  const imported = importClassicBoard(JSON.parse(JSON.stringify(board)));
  assert.deepEqual(imported, board);
  const custom = createClassic(2, 15, { board: imported });
  assert.equal(custom.board[16].imageUrl, board.tiles[16].imageUrl);
  assert.equal(custom.board[31].rent, 0);
  assert.equal(custom.board[31].index, 31);
  assert.throws(() =>
    importClassicBoard({
      ...board,
      tiles: board.tiles.map((tile, i) => (i === 16 ? { ...tile, kind: 'PROPERTY' } : tile)),
    }),
  );
  const original = makeBoard('campus');
  const upgraded = importClassicBoard(original);
  assert.equal(upgraded.tiles.length, 32);
  assert.equal(upgraded.tiles[1].name, original.tiles[1].name);

  custom.board[31].ownerId = custom.players[1].id;
  custom.players[0].position = 1;
  const moved = play(
    {
      ...custom,
      deck: { drawPile: [{ id: 'a', steps: -2, title: 'Back', description: 'Test' }], discardPile: [] },
    },
    { type: 'draw' },
  );
  const resolved = play(moved, { type: 'finish' });
  assert.equal(resolved.turn.offer, 'takeover');
  assert.equal(resolved.players[0].cash, 10000);
});
