import type { BuildingLevel, Debt, Player, PlayerId, PropertyTile, RoundLimit, TileData } from '../types/game.ts';

// ค่าเริ่มต้นสำหรับปรับสมดุลเกม ไล่ตั้งแต่ Lv.0 ถึง Lv.3
const RENT_RATES = [10, 20, 40, 80] as const;
const BANK_SALE_RATE = 60;
const LOWER_LEVEL = [0, 0, 1, 2] as const satisfies readonly BuildingLevel[];

export function getUpgradeCost(tile: PropertyTile): number | null {
  return tile.level === 3 ? null : buildingCost(tile);
}

export function getRent(tile: TileData, visitorId?: PlayerId, hasFreeRent = false): number {
  if (tile.kind !== 'PROPERTY' || tile.ownerId === null || tile.ownerId === visitorId || hasFreeRent) return 0;
  const rent = tile.rent === undefined
    ? Math.ceil((tile.price * RENT_RATES[tile.level]) / 100)
    : tile.rent * 2 ** tile.level;
  return rent * (tile.rentMultiplier ?? 1);
}

// เลือกได้คนละหนึ่งแปลง ย้ายบัฟได้แต่ไม่คูณซ้อน
export function applyFestival(board: readonly TileData[], ownerId: PlayerId, tileIndex: number): TileData[] {
  const selected = board.find(tile => tile.index === tileIndex);
  if (selected?.kind !== 'PROPERTY' || selected.ownerId !== ownerId) {
    throw new RangeError('Festival requires a property owned by the player.');
  }
  return board.map((tile): TileData => {
    if (tile.kind !== 'PROPERTY' || tile.ownerId !== ownerId) return tile;
    return { ...tile, rentMultiplier: tile.index === tileIndex ? 2 : 1 };
  });
}

export function getTakeoverPrice(tile: TileData, buyerId: PlayerId, multiplier = 1.5): number | null {
  if (!Number.isFinite(multiplier) || multiplier < 1.5 || multiplier > 2) {
    throw new RangeError('Takeover multiplier must be between 1.5 and 2.');
  }
  if (tile.kind !== 'PROPERTY' || tile.ownerId === null || tile.ownerId === buyerId || tile.level === 3) return null;
  // ใช้ใบเสนอราคานี้หลังจัดการค่าผ่านทางของเทิร์นนั้นแล้ว
  return Math.ceil(propertyValue(tile) * multiplier);
}

type SaleKind = 'BUILDING' | 'PROPERTY';
interface BankSale {
  tileIndex: number;
  kind: SaleKind;
}

function buildingCost(tile: PropertyTile): number {
  return Math.ceil(tile.price / 2);
}

function propertyValue(tile: PropertyTile): number {
  return tile.price + tile.level * buildingCost(tile);
}

// นับมูลค่าเต็มเมื่อจัดอันดับ ธนาคารจ่าย 60% เฉพาะตอนขายคืน
export function getNetWorth(player: Pick<Player, 'id' | 'cash'>, board: readonly TileData[]): number {
  return board.reduce((sum, tile) => {
    if (tile.kind !== 'PROPERTY' || tile.ownerId !== player.id) return sum;
    return sum + propertyValue(tile);
  }, player.cash);
}

// ตรวจเมื่อจบเทิร์น นับเฉพาะรอบที่จบแล้ว และให้ชนะร่วมกันเมื่อมูลค่าเท่ากัน
export function getWinners(
  players: readonly Pick<Player, 'id' | 'cash' | 'status'>[],
  board: readonly TileData[],
  completedRounds: number,
  roundLimit: RoundLimit,
): PlayerId[] {
  const active = players.filter(player => player.status === 'ACTIVE');
  if (active.length <= 1) return active.map(player => player.id);
  if (!roundLimit || completedRounds < roundLimit) return [];
  const standings = active.map(player => ({ id: player.id, value: getNetWorth(player, board) }));
  const highest = Math.max(...standings.map(player => player.value));
  return standings.filter(player => player.value === highest).map(player => player.id);
}

export function getBankSaleValue(tile: PropertyTile, kind: SaleKind): number {
  if (kind === 'BUILDING' && tile.level === 0) return 0;
  const value = kind === 'BUILDING' ? buildingCost(tile) : propertyValue(tile);
  return Math.floor((value * BANK_SALE_RATE) / 100);
}

interface DebtResult {
  status: 'PAID' | 'RESOLVING_DEBT' | 'BANKRUPT';
  cash: number;
  payment: number;
  board: readonly TileData[];
}

interface RentResult extends DebtResult {
  debt: Debt | null;
  takeoverPrice: number | null;
}

// กรณีตกที่ดินของคนอื่น ให้ขายทรัพย์ทีละรายการจนจ่ายค่าเช่าครบ
export function resolveRent(
  visitor: Pick<Player, 'id' | 'cash' | 'position' | 'hasFreeRent'>,
  board: readonly TileData[],
  multiplier = 1.5,
  sale?: BankSale,
): RentResult {
  const tile = board.find(item => item.index === visitor.position);
  if (tile?.kind !== 'PROPERTY' || tile.ownerId === null || tile.ownerId === visitor.id) {
    throw new RangeError('Rent requires a property owned by another player.');
  }
  const debt: Debt = {
    debtorId: visitor.id,
    creditorId: tile.ownerId,
    amount: getRent(tile, visitor.id, visitor.hasFreeRent),
  };
  const result:DebtResult = debt.amount === 0
    ? { status:'PAID', payment:0, cash:visitor.cash, board }
    : resolveDebt(debt, visitor.cash, board, sale);
  const price = result.status === 'PAID' ? getTakeoverPrice(tile, visitor.id, multiplier) : null;
  return {
    ...result,
    debt: result.status === 'RESOLVING_DEBT' ? debt : null,
    takeoverPrice: price !== null && result.cash >= price ? price : null,
  };
}

export function resolveDebt(
  debt: Debt,
  cash: number,
  board: readonly TileData[],
  sale?: BankSale,
): DebtResult {
  if (!Number.isSafeInteger(cash) || cash < 0 || !Number.isSafeInteger(debt.amount) || debt.amount <= 0) {
    throw new RangeError('Debt and cash must be valid whole amounts.');
  }
  if (cash >= debt.amount) {
    return { status: 'PAID', cash: cash - debt.amount, payment: debt.amount, board };
  }

  if (sale) {
    const tile = board.find(({ index }) => index === sale.tileIndex);
    if (tile?.kind !== 'PROPERTY' || tile.ownerId !== debt.debtorId || (sale.kind === 'BUILDING' && tile.level === 0)) {
      throw new RangeError('Debtor does not own the selected asset.');
    }
    const soldTile: PropertyTile = sale.kind === 'BUILDING'
      ? { ...tile, level: LOWER_LEVEL[tile.level] }
      : { ...tile, level: 0, ownerId: null, rentMultiplier: 1 };
    const nextBoard = board.map((entry) => entry.index === tile.index ? soldTile : entry);
    return resolveDebt(debt, cash + getBankSaleValue(tile, sale.kind), nextBoard);
  }

  // รอให้ผู้เล่นเลือกทรัพย์ขาย เก็บเงินไว้จนจ่ายครบหรือขายจนหมด
  const hasAssets = board.some((tile) => tile.kind === 'PROPERTY' && tile.ownerId === debt.debtorId);
  if (hasAssets) return { status: 'RESOLVING_DEBT', cash, payment: 0, board };
  return { status: 'BANKRUPT', cash: 0, payment: cash, board };
}
