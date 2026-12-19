import type { BoardTemplate as ClassicBoard, PropertyZone } from '../types/game.ts';
import { generateBoard as generateClassicBoard } from './boardGenerator.ts';
import { BOARD_SIZE } from './boardLayout.ts';
import type { BoardTemplate, BoardTheme, Character, EventCard } from '../types/legacy.ts';
import { generateBoard } from './legacyBoard.ts';
import { validateDeck } from './deckEngine.ts';
import { isCardSteps } from './movement.ts';

export const themes = ['campus', 'gamer', 'city'] as const;
export const shapes = ['pawn', 'robot', 'duck', 'capsule'] as const;

export interface CustomContent {
  board?: BoardTemplate;
  deck?: EventCard[];
  character?: Character;
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('รูปแบบข้อมูลไม่ถูกต้อง');
  return value as Record<string, unknown>;
}
function label(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('กรุณากรอกชื่อและข้อความที่จำเป็น');
  return value.trim();
}
function color(value: unknown) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error('สีต้องอยู่ในรูปแบบ #RRGGBB');
  return value;
}
function amount(value: unknown, signed = false) {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    Math.abs(value) > 999999999 ||
    (!signed && value < 0)
  ) {
    throw new Error('จำนวนเงินต้องเป็นจำนวนเต็มในช่วงที่รองรับ');
  }
  return value;
}
export function optionalImage(key: 'imageUrl' | 'badgeUrl', value: unknown) {
  if (value === undefined || (typeof value === 'string' && !value.trim())) return {};
  if (typeof value === 'string' && /^\/api\/assets\/[a-f0-9-]+$/i.test(value)) return { [key]: value };
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim()) || !URL.canParse(value.trim())) {
    throw new Error('ลิงก์รูปต้องขึ้นต้นด้วย http:// หรือ https://');
  }
  return { [key]: value.trim() };
}
function optionalText(value: unknown, max = 280) {
  if (value === undefined || (typeof value === 'string' && !value.trim())) return {};
  if (typeof value !== 'string') throw new Error('รายละเอียดสถานที่ต้องเป็นข้อความ');
  const trimmed = value.trim();
  if (trimmed.length > max) throw new Error(`รายละเอียดสถานที่ต้องไม่เกิน ${max} ตัวอักษร`);
  return { description: trimmed };
}

export function makeBoard(theme: BoardTheme): BoardTemplate {
  const tiles = generateBoard(theme).map((tile) => {
    if (tile.kind !== 'PROPERTY') return tile;
    const { ownerId: _ownerId, level: _level, ...template } = tile;
    return template;
  });
  return { id: 'local-board', name: theme, theme, tiles };
}
export function makeClassicBoard(theme: BoardTheme): ClassicBoard {
  return {
    id: 'local-board',
    name: theme,
    theme,
    tiles: generateClassicBoard(theme).map((tile) => {
      if (tile.kind !== 'PROPERTY') return tile;
      const { ownerId: _owner, level: _level, rentMultiplier: _buff, ...template } = tile;
      return template;
    }),
  };
}

export function parseClassicBoard(value: unknown): ClassicBoard {
  const raw = record(value);
  if (!isTheme(raw.theme)) throw new Error('ธีมกระดานไม่ถูกต้อง');
  const board = makeClassicBoard(raw.theme);
  const tiles = raw.tiles;
  if (!Array.isArray(tiles) || tiles.length !== BOARD_SIZE) throw new Error('กระดานต้องมี 32 ช่อง');
  return {
    ...board,
    name: label(raw.name),
    tiles: board.tiles.map((original, index) => {
      const tile = record(tiles[index]);
      if (tile.index !== index || tile.kind !== original.kind)
        throw new Error('ตำแหน่งหรือประเภทช่องไม่ตรงกับกระดาน');
      const details = {
        name: label(tile.name),
        ...optionalText(tile.description),
        ...optionalImage('imageUrl', tile.imageUrl),
      };
      if (original.kind !== 'PROPERTY') return { ...original, ...details };
      const zone = zones.find((value) => value === tile.zone);
      if (!zone) throw new Error('โซนสีไม่ถูกต้อง');
      return {
        ...original,
        ...details,
        zone,
        color: color(tile.color),
        price: amount(tile.price),
        ...(tile.rent === undefined ? {} : { rent: amount(tile.rent) }),
      };
    }),
  };
}

function isTheme(value: unknown): value is BoardTheme {
  return themes.some((theme) => theme === value);
}

export const zones = [
  'green',
  'blue',
  'teal',
  'purple',
  'pink',
  'yellow',
  'orange',
  'red',
] as const satisfies readonly PropertyZone[];

export function upgradeBoard(old: BoardTemplate): ClassicBoard {
  const fresh = makeClassicBoard(old.theme);
  const properties = old.tiles.filter((tile) => tile.kind === 'PROPERTY');
  return {
    ...fresh,
    name: old.name,
    tiles: fresh.tiles.map((tile) => {
      if (tile.kind === 'PROPERTY') {
        const previous = properties.shift();
        return previous ? { ...previous, index: tile.index, zone: tile.zone } : tile;
      }
      const previous = old.tiles.find((item) => item.kind === tile.kind);
      if (!previous) return tile;
      return {
        ...tile,
        name: previous.name,
        ...optionalText(previous.description),
        ...optionalImage('imageUrl', previous.imageUrl),
      };
    }),
  };
}

export function importClassicBoard(value: unknown): ClassicBoard {
  const tiles = record(value).tiles;
  return Array.isArray(tiles) && tiles.length === 20 ? upgradeBoard(parseBoard(value)) : parseClassicBoard(value);
}

export function parseBoard(value: unknown): BoardTemplate {
  const { theme, tiles } = record(value);
  if (!themes.some((item) => item === theme) || !Array.isArray(tiles) || tiles.length !== 20) {
    throw new Error('กระดานต้องมีธีมที่รองรับและครบ 20 ช่อง');
  }
  const baseline = makeBoard(theme as BoardTheme);
  return {
    ...baseline,
    tiles: baseline.tiles.map((original, index) => {
      const tile = record(tiles[index]);
      if (tile.index !== index || tile.kind !== original.kind)
        throw new Error('ตำแหน่งหรือประเภทช่องไม่ตรงกับกระดาน');
      const common = {
        name: label(tile.name),
        ...optionalText(tile.description),
        ...optionalImage('imageUrl', tile.imageUrl),
      };
      if (original.kind !== 'PROPERTY') return { ...original, ...common };
      return {
        ...original,
        ...common,
        color: color(tile.color),
        price: amount(tile.price),
        ...(tile.rent === undefined ? {} : { rent: amount(tile.rent) }),
      };
    }),
  };
}

export function parseDeck(value: unknown): EventCard[] {
  if (!Array.isArray(value)) throw new Error('ไฟล์สำรับต้องเป็นรายการการ์ด');
  const cards = value.map((raw): EventCard => {
    const card = record(raw);
    if (!isCardSteps(card.steps)) throw new Error('จำนวนก้าวต้องอยู่ในช่วงที่กำหนด');
    return {
      id: label(card.id),
      title: label(card.title),
      description: label(card.description),
      steps: card.steps,
      ...optionalImage('imageUrl', card.imageUrl),
      ...(card.moneyDelta === undefined ? {} : { moneyDelta: amount(card.moneyDelta, true) }),
    };
  });
  const [error] = validateDeck(cards);
  if (error) throw new Error(error);
  if (new Set(cards.map((card) => card.id)).size !== cards.length) throw new Error('รหัสการ์ดในสำรับซ้ำกัน');
  return cards;
}

export function parseCharacter(value: unknown): Character {
  const character = record(value);
  const shape = shapes.find((item) => item === character.shape);
  if (!shape) throw new Error('รูปทรงตัวละครไม่ถูกต้อง');
  return {
    id: label(character.id),
    name: label(character.name),
    color: color(character.color),
    shape,
    ...optionalImage('badgeUrl', character.badgeUrl),
  };
}

export function readContent<K extends keyof CustomContent, T>(
  key: K,
  parse: (value: unknown) => T,
): T | undefined {
  try {
    const data = localStorage.getItem('campus-go:' + key);
    return data === null ? undefined : parse(JSON.parse(data));
  } catch {
    return undefined;
  }
}

export function saveContent<K extends keyof CustomContent>(key: K, value: NonNullable<CustomContent[K]>) {
  localStorage.setItem('campus-go:' + key, JSON.stringify(value));
}

export function loadCustomContent(): CustomContent {
  const board = readContent('board', parseBoard);
  const deck = readContent('deck', parseDeck);
  const character = readContent('character', parseCharacter);
  return { ...(board && { board }), ...(deck && { deck }), ...(character && { character }) };
}
