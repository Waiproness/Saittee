import type {
  BoardTemplate as ClassicTemplate, GameState as ClassicState, Player as ClassicPlayer,
  PropertyTile, SpecialTile, TileBase,
} from './game';

// รูปแบบข้อมูลของหน้าเกมและห้องเดิม 20 ช่อง
export type { BoardTheme, BuildingLevel, CardSteps, Character, Debt, EventCard, TurnState } from './game';

type LegacySpecial = Extract<SpecialTile, { kind: 'START' | 'ISLAND' | 'WARP' }> | (TileBase & { kind: 'FREE_RENT' });
export type TileData = PropertyTile | LegacySpecial;
export interface BoardTemplate extends Omit<ClassicTemplate, 'tiles'> {
  tiles: readonly (Omit<PropertyTile, 'ownerId' | 'level' | 'rentMultiplier'> | LegacySpecial)[];
}

export interface Player extends Omit<ClassicPlayer, 'playerTag' | 'helperUsesLeft'> {
  hasFreeRent: boolean;
}

export interface GameState extends Pick<ClassicState, 'currentPlayerId' | 'deck' | 'turnNumber'> {
  board: readonly TileData[];
  players: readonly Player[];
  turn: Extract<ClassicState['turn'], { phase: 'MOVING' }> | { phase: 'WAITING_FOR_DRAW' };
}
