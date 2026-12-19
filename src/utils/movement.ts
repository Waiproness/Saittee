import type { CardSteps, MovementResult } from '../types/game.ts';
import { BOARD_SIZE, START_INDEX, START_REWARD } from './boardLayout.ts';

export function isCardSteps(steps: unknown): steps is CardSteps {
  return typeof steps === 'number' && Number.isInteger(steps)
    && ((steps >= 2 && steps <= 12) || (steps >= -6 && steps <= -1));
}

export function calculateMovement(startIndex: number, steps: number, totalTiles = BOARD_SIZE): MovementResult {
  if (totalTiles !== BOARD_SIZE && totalTiles !== 20) throw new RangeError('Unsupported board size.');
  if (!Number.isInteger(startIndex) || startIndex < 0 || startIndex >= totalTiles) {
    throw new RangeError('Start index is outside the board.');
  }
  if (!isCardSteps(steps)) {
    throw new RangeError('Card movement must be +2..+12 or -1..-6.');
  }

  const direction = Math.sign(steps);
  const path: number[] = [];
  let finalIndex = startIndex;
  for (let step = 0; step < Math.abs(steps); step++) {
    finalIndex = (finalIndex + direction + totalTiles) % totalTiles;
    path.push(finalIndex);
  }

  // นับ START จากช่องที่เดินเข้าเท่านั้น และต้องเดินหน้า
  const startBonus = direction > 0 && path.includes(START_INDEX) ? START_REWARD : 0;
  return { path, finalIndex, startBonus };
}
