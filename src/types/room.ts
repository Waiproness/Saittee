import type { Classic } from '../utils/classicSandbox';
export type OnlineGame = Classic;
export const icons = ['😍', '🤣', '😭', '😎', '😤', '🎉'];
export const commands = {
  start: 'START_GAME',
  leave: 'LEAVE_ROOM',
  speed: 'SET_SPEED',
  draw: 'DRAW_CARD',
  roll: 'ROLL_DICE',
  land: 'LAND',
  festival: 'SET_FESTIVAL_X2',
  warp: 'WARP_TO_TILE',
  startBuild: 'START_BUILD',
  chance: 'RESOLVE_CHANCE',
  guess: 'MINIGAME_GUESS',
  cashout: 'MINIGAME_CASHOUT',
  shield: 'USE_SHIELD',
  release: 'RELEASE',
  skip: 'SKIP',
  buy: 'BUY_PROPERTY',
  upgrade: 'UPGRADE_PROPERTY',
  takeover: 'TAKEOVER_PROPERTY',
  pass: 'PASS',
  sell: 'SELL_ASSET_FOR_DEBT',
  bankrupt: 'DECLARE_BANKRUPT',
} as const;
export interface Room {
  room_code: string;
  room_name: string;
  board_id: string | null;
  deck_id: string | null;
  status: 'LOBBY' | 'PLAYING' | 'GAME_OVER';
  host_id: string;
  member_ids: string[];
  max_players: number;
  turn_limit: 0 | 15 | 20;
  version: number;
  deadline: string | null;
  game_state: OnlineGame;
}
export type Command = keyof typeof commands;
export type SendAction = (command: Command, args?: Record<string, unknown>) => Promise<void>;
export interface Profile {
  id: string;
  player_tag: string;
  display_name: string;
  avatar_url: string | null;
  username?: string | null;
  is_guest?: boolean;
}
