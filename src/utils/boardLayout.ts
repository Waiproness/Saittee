export const TILES_PER_SIDE = 8; // นับมุมต้นด้าน ส่วนมุมปลายจะอยู่ด้านถัดไป
export const BOARD_SIZE = TILES_PER_SIDE * 4;
export const START_INDEX = 0;
export const START_REWARD = 2_000;

export interface TilePlacement {
  index: number;
  position: [x: number, y: number, z: number];
}

export function getBoardLayout(spacing = 2): TilePlacement[] {
  if (!Number.isFinite(spacing) || spacing <= 0) {
    throw new RangeError('Tile spacing must be positive and finite.');
  }

  const half = (TILES_PER_SIDE * spacing) / 2;
  // กล้องมองจาก +X,+Z จะเห็น START ด้านล่าง เดินตามเข็มไปมุมซ้ายก่อน
  return Array.from({ length: BOARD_SIZE }, (_, index): TilePlacement => {
    const along = (index % TILES_PER_SIDE) * spacing;
    switch (Math.floor(index / TILES_PER_SIDE)) {
      case 0: return { index, position: [half - along, 0, half] };
      case 1: return { index, position: [-half, 0, half - along] };
      case 2: return { index, position: [-half + along, 0, -half] };
      default: return { index, position: [half, 0, -half + along] };
    }
  });
}
