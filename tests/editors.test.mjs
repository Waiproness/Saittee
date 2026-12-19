import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBoard, parseDeck, parseCharacter } from '../src/utils/editorData.ts';
import { generateBoard } from '../src/utils/legacyBoard.ts';
import { createSandbox, startDraw, finishMove } from '../src/utils/sandbox.ts';
import { getRent } from '../src/utils/economy.ts';

test('นำเข้าข้อมูลและใช้ใน Sandbox โดยรักษากติกาช่องพิเศษ', () => {
  const tiles = generateBoard('campus');
  tiles[1] = { ...tiles[1], name: 'Custom', rent: 123 };
  const board = parseBoard({ theme: 'campus', tiles });
  assert.equal(board.tiles[1].rent, 123);
  assert.equal(getRent({ ...board.tiles[1], ownerId: 'p1', level: 2 }), 492);
  assert.throws(() => parseBoard({ theme: 'campus', tiles: [{ ...tiles[0], kind: 'PROPERTY' }, ...tiles.slice(1)] }));
  const cards = Array.from({ length: 10 }, (_, id) => ({
    id: String(id), title: 'Custom', description: 'Test', steps: -1, moneyDelta: 500,
  }));
  const deck = parseDeck(cards);
  assert.throws(() => parseDeck(cards.slice(1)));
  assert.throws(() => parseDeck(cards.map(card => ({ ...card, steps: -7 }))));
  const character = parseCharacter({ id: 'duck', name: 'Duck', color: '#ffaa11', shape: 'duck' });
  const game = createSandbox(2, { board, deck, character });
  assert.equal(game.board[1].name, 'Custom');
  assert.equal(game.players[0].character.shape, 'duck');
  assert.equal(finishMove(startDraw(game)).players[0].cash, 10500);
});
