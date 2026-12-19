import type { BoardTemplate, Character, EventCard } from '../types/game.ts';
import { loadCustomContent, parseClassicBoard, parseCharacter, parseDeck, upgradeBoard } from './editorData.ts';

export interface ClassicContent {
  board?: BoardTemplate;
  deck?: EventCard[];
  character?: Character;
}
export interface LibraryItem<T> {
  id: string;
  name: string;
  data: T;
}
type Content = Required<ClassicContent>;
export type LibraryKind = keyof Content;
const keys = { board: 'custom_boards', deck: 'custom_decks', character: 'custom_characters' };
const parsers: { [K in LibraryKind]: (value: unknown) => Content[K] } = {
  board: parseClassicBoard,
  deck: parseDeck,
  character: parseCharacter,
};

export function readLibrary<K extends LibraryKind>(kind: K): LibraryItem<Content[K]>[] {
  const stored = localStorage.getItem(keys[kind]);
  if (stored === null) {
    // เปิดงานจาก Studio รุ่นเดิมได้ และจะบันทึกในคลังใหม่เมื่อกด Save
    const old = loadCustomContent();
    const { board, ...rest } = old;
    const initial: ClassicContent = { ...rest, ...(board ? { board: upgradeBoard(board) } : {}) };
    const value = initial[kind];
    if (!value) return [];
    const name = kind === 'deck' ? 'สำรับเดิม' : kind === 'board' ? initial.board!.name : initial.character!.name;
    const id = kind === 'character' ? initial.character!.id : 'legacy';
    return [{ id, name, data: parsers[kind](value) }];
  }
  let items: unknown;
  try {
    items = JSON.parse(stored);
  } catch {
    return [];
  }
  if (!Array.isArray(items)) return [];
  return items.flatMap((item: unknown) => {
    if (
      !item ||
      typeof item !== 'object' ||
      !('id' in item) ||
      typeof item.id !== 'string' ||
      !('name' in item) ||
      typeof item.name !== 'string' ||
      !('data' in item)
    )
      return [];
    try {
      return [{ id: item.id, name: item.name, data: parsers[kind](item.data) }];
    } catch {
      return [];
    }
  });
}

export function storeLibrary<K extends LibraryKind>(kind: K, item: LibraryItem<Content[K]>): void {
  const name = item.name.trim();
  if (!name) throw new Error('กรุณาตั้งชื่อก่อนบันทึก');
  const next = [{ ...item, name }, ...readLibrary(kind).filter((entry) => entry.id !== item.id)];
  localStorage.setItem(keys[kind], JSON.stringify(next));
}

export type Selection = Record<LibraryKind, string>;
export function defaultSelection(): Selection {
  return {
    board: readLibrary('board')[0]?.id ?? '',
    deck: readLibrary('deck')[0]?.id ?? '',
    character: readLibrary('character')[0]?.id ?? '',
  };
}

export function loadSelection(selection: Selection): ClassicContent {
  const board = readLibrary('board').find((item) => item.id === selection.board)?.data;
  const deck = readLibrary('deck').find((item) => item.id === selection.deck)?.data;
  const character = readLibrary('character').find((item) => item.id === selection.character)?.data;
  return { ...(board && { board }), ...(deck && { deck }), ...(character && { character }) };
}
