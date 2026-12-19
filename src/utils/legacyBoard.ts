import type { BoardTheme, PropertyZone } from '../types/game.ts';
import type { TileData } from '../types/legacy.ts';
import { START_INDEX, START_REWARD, type TilePlacement } from './boardLayout.ts';
import { THEME_NAMES } from './boardGenerator.ts';
import { calculateMovement as move } from './movement.ts';
import { shuffle } from './shuffle.ts';

// ใช้เฉพาะหน้าจอและห้อง v1 ที่เก็บตำแหน่งบนกระดาน 20 ช่อง
const TILES_PER_SIDE = 5;
const BOARD_SIZE = TILES_PER_SIDE * 4;

export function calculateMovement(startIndex: number, steps: number) {
  return move(startIndex, steps, BOARD_SIZE);
}

export function getBoardLayout(spacing = 2): TilePlacement[] {
  if (!Number.isFinite(spacing) || spacing <= 0) {
    throw new RangeError('Tile spacing must be positive and finite.');
  }

  const half = (TILES_PER_SIDE * spacing) / 2;
  // คำนวณทีละด้านบนระนาบ XZ โดยมุมปลายเป็นจุดเริ่มของด้านถัดไป
  return Array.from({ length: BOARD_SIZE }, (_, index): TilePlacement => {
    const along = (index % TILES_PER_SIDE) * spacing;
    switch (Math.floor(index / TILES_PER_SIDE)) {
      case 0: return { index, position: [-half + along, 0, half] };
      case 1: return { index, position: [half, 0, half - along] };
      case 2: return { index, position: [half - along, 0, -half] };
      default: return { index, position: [-half, 0, -half + along] };
    }
  });
}

const ZONES = [
  { zone: 'green', color: '#44B878', price: 600 },
  { zone: 'blue', color: '#439FE0', price: 900 },
  { zone: 'orange', color: '#F29B42', price: 1200 },
  { zone: 'red', color: '#E16160', price: 1500 },
] as const satisfies readonly { zone: PropertyZone; color: string; price: number }[];

export function generateBoard(theme: BoardTheme, random: () => number = Math.random): TileData[] {
  const names = shuffle(THEME_NAMES[theme].slice(0, 16), random);
  return Array.from({ length: BOARD_SIZE }, (_, index): TileData => {
    switch (index) {
      case START_INDEX: return { index, kind: 'START', name: 'START', color: '#F7CE55', reward: START_REWARD };
      case 5: return { index, kind: 'ISLAND', name: 'เกาะร้าง', color: '#B58761', skipTurns: 1, releaseFee: 500 };
      case 10: return { index, kind: 'WARP', name: 'ประตูวาร์ป', color: '#A080E8' };
      case 15: return { index, kind: 'FREE_RENT', name: 'จุดพักฟรี', color: '#53BAAA' };
      default: {
        // ช่องพิเศษแบ่งขอบกระดานเป็นสี่โซน โซนละสี่แปลง
        const zone = ZONES[Math.floor(index / TILES_PER_SIDE)];
        const name = names.shift();
        if (!zone || !name) throw new Error('Board theme has incomplete property data.');
        return { ...zone, index, name, kind: 'PROPERTY', ownerId: null, level: 0 };
      }
    }
  });
}
