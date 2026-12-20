export type BoardTheme = 'campus' | 'gamer' | 'city';
export type PropertyZone = 'green' | 'blue' | 'orange' | 'red' | 'purple' | 'pink' | 'teal' | 'yellow';
export type RoundLimit = 0 | 15 | 20;
export type GameSpeed = 0.25 | 0.5 | 0.75 | 1 | 1.5 | 2;
export type HelperUses = 0 | 1 | 2 | 3;
export type BuildingLevel = 0 | 1 | 2 | 3;
export type PlayerId = string;
export type CardSteps = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | -1 | -2 | -3 | -4 | -5 | -6;

export interface TileBase {
  index: number;
  name: string;
  color: string;
  description?: string;
  imageUrl?: string;
}

// ข้อมูลซื้อขายมีเฉพาะช่องที่ดิน
export interface PropertyTile extends TileBase {
  kind: 'PROPERTY';
  zone: PropertyZone;
  price: number;
  rent?: number;
  ownerId: PlayerId | null;
  level: BuildingLevel;
  rentMultiplier?: 1 | 2 | 4; // กระดานเก่าที่ไม่มีค่านี้คิดค่าเช่าปกติ
}

export type SpecialTile = TileBase & (
  | { kind: 'START'; reward: number }
  | { kind: 'ISLAND'; skipTurns: number; releaseFee: number }
  | { kind: 'WARP' }
  | { kind: 'FESTIVAL' }
  | { kind: 'CHANCE' }
  | { kind: 'MINIGAME' }
  | { kind: 'EVENT' }
);

export type TileData = PropertyTile | SpecialTile;
export type TileType = TileData['kind'];

export interface EventCard {
  id: string;
  title: string;
  description: string;
  steps: CardSteps;
  moneyDelta?: number;
  imageUrl?: string;
}

export interface DeckState {
  drawPile: readonly EventCard[];
  discardPile: readonly EventCard[];
}

export interface Character {
  id: string;
  name: string;
  color: string;
  shape: 'cube' | 'sphere' | 'cone' | 'capsule' | 'pawn' | 'robot' | 'duck';
  badgeUrl?: string;
}

export interface PlayerProfile {
  id: PlayerId;
  playerTag: string;
  displayName: string;
}

export interface Player extends PlayerProfile {
  character: Character;
  position: number;
  cash: number;
  skipTurns: number;
  hasFreeRent?: boolean;
  shields?: number;
  doublesCount?: number;
  helperUsesLeft: HelperUses;
  status: 'ACTIVE' | 'BANKRUPT';
}

export interface DiceRoll {
  d1: 1 | 2 | 3 | 4 | 5 | 6;
  d2: 1 | 2 | 3 | 4 | 5 | 6;
  isDouble: boolean;
}

export type ChanceEffect =
  | 'ANGEL_SHIELD'
  | 'LOTTERY'
  | 'DIVIDEND'
  | 'GO_START'
  | 'FREE_WARP'
  | 'FREE_FESTIVAL'
  | 'PROPERTY_TAX'
  | 'REPAIR_TAX'
  | 'SHIPWRECK'
  | 'CHARITY';

export interface ChanceCard {
  id: ChanceEffect;
  title: string;
  description: string;
  tone: 'good' | 'bad';
}

export type VictoryReason = 'BANKRUPT' | 'ROUNDS' | 'TRIPLE_COLOR' | 'LINE_MONOPOLY';

export interface Debt {
  debtorId: PlayerId;
  creditorId: PlayerId | null; // null คือธนาคาร
  amount: number;
}

export interface MovementResult {
  path: readonly number[];
  finalIndex: number;
  startBonus: number;
}

// เก็บข้อมูลประกอบไว้กับสถานะที่ต้องใช้ข้อมูลนั้น
export type TurnState =
  | { phase: 'LOBBY' }
  | { phase: 'WAITING_DRAW'; deadlineAt: number }
  | { phase: 'MOVING'; card: EventCard; movement: MovementResult; dice?: DiceRoll; auto?: boolean }
  | { phase: 'RESOLVING_TILE' }
  | { phase: 'CHOOSING_ISLAND_RELEASE' }
  | { phase: 'CHOOSING_WARP' }
  | { phase: 'CHOOSING_FESTIVAL' }
  | { phase: 'CHOOSING_START_BUILD' }
  | { phase: 'CHOOSING_SHIELD'; rent: number; ownerId: PlayerId }
  | { phase: 'OFFER'; offer: 'buy' | 'upgrade' | 'takeover'; cost: number }
  | { phase: 'CHANCE'; card: ChanceCard }
  | { phase: 'MINIGAME'; round: 1 | 2 | 3; pot: number; lastFlip?: 'heads' | 'tails'; won?: boolean }
  | { phase: 'RESOLVING_DEBT'; debt: Debt }
  | { phase: 'TURN_END' }
  | { phase: 'GAME_OVER'; winnerIds: readonly PlayerId[]; reason?: VictoryReason };

export type TurnPhase = TurnState['phase'];

export interface GameState {
  board: readonly TileData[];
  players: readonly Player[];
  deck: DeckState;
  currentPlayerId: PlayerId;
  turnNumber: number;
  round: number; // หนึ่งรอบจบเมื่อผู้เล่นที่ยังอยู่เล่นครบทุกคน
  roundLimit: RoundLimit;
  speed?: GameSpeed;
  turn: TurnState;
}

export interface BoardTemplate {
  id: string;
  name: string;
  theme: BoardTheme;
  tiles: readonly (Omit<PropertyTile, 'ownerId' | 'level' | 'rentMultiplier'> | SpecialTile)[];
}

export interface EventDeck {
  id: string;
  name: string;
  cards: readonly EventCard[];
}

export interface PlayerLibrary {
  playerId: PlayerId;
  characters: readonly Character[];
  boards: readonly BoardTemplate[];
  decks: readonly EventDeck[];
}
