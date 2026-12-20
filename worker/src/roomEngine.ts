import { play, current, isGameSpeed, pickUniquePawnColor, type Action, type Classic } from '../../src/utils/classicSandbox.ts';
import type { BuildingLevel } from '../../src/types/game.ts';
import type { Profile, Room } from '../../src/types/room.ts';
type Input = Record<string, unknown>;

function isLevel(v: unknown): v is BuildingLevel {
  return v === 0 || v === 1 || v === 2 || v === 3;
}

function actionFor(game: Classic, input: Input): Action {
  const { turn } = game;
  const { type, index, kind, direction, parity, level, pick } = input;
  switch (turn.phase) {
    case 'WAITING_DRAW':
      if (type === 'DRAW_CARD') return { type: 'draw' };
      if (type === 'USE_HELPER' && (direction === 'forward' || direction === 'backward'))
        return { type: 'draw', direction };
      if (type === 'ROLL_DICE')
        return parity === 'odd' || parity === 'even' ? { type: 'roll', parity } : { type: 'roll' };
      break;
    case 'MOVING':
      if (type === 'LAND') return { type: 'finish' };
      break;
    case 'OFFER':
      if (type === 'PASS') return { type: 'pass' };
      if (
        type ===
        { buy: 'BUY_PROPERTY', upgrade: 'UPGRADE_PROPERTY', takeover: 'TAKEOVER_PROPERTY' }[turn.offer]
      )
        return isLevel(level) ? { type: 'accept', level } : { type: 'accept' };
      break;
    case 'CHOOSING_WARP':
    case 'CHOOSING_FESTIVAL':
    case 'CHOOSING_START_BUILD':
      if (type === 'PASS' && turn.phase !== 'CHOOSING_WARP') return { type: 'pass' };
      if (
        type ===
          {
            CHOOSING_WARP: 'WARP_TO_TILE',
            CHOOSING_FESTIVAL: 'SET_FESTIVAL_X2',
            CHOOSING_START_BUILD: 'START_BUILD',
          }[turn.phase] &&
        typeof index === 'number' &&
        Number.isInteger(index)
      )
        return { type: 'choose', index };
      break;
    case 'CHANCE':
      if (type === 'RESOLVE_CHANCE' || type === 'PASS') return { type: 'accept' };
      break;
    case 'MINIGAME':
      if (type === 'MINIGAME_GUESS' && (pick === 'heads' || pick === 'tails'))
        return { type: 'guess', pick };
      if (type === 'MINIGAME_CASHOUT' || type === 'PASS') return { type: 'accept' };
      break;
    case 'CHOOSING_SHIELD':
      if (type === 'USE_SHIELD') return { type: 'accept' };
      if (type === 'PASS') return { type: 'pass' };
      break;
    case 'CHOOSING_ISLAND_RELEASE':
      if (type === 'ROLL_DICE') return { type: 'roll' };
      if (type === 'RELEASE' || type === 'SKIP') return { type: type === 'RELEASE' ? 'accept' : 'pass' };
      break;
    case 'RESOLVING_DEBT':
      if (type === 'DECLARE_BANKRUPT') return { type: 'bankrupt' };
      if (
        type === 'SELL_ASSET_FOR_DEBT' &&
        typeof index === 'number' &&
        (kind === 'BUILDING' || kind === 'PROPERTY')
      )
        return { type: 'sell', index, kind };
  }
  throw new Error('คำสั่งไม่ตรงกับเทิร์น');
}

function movingDuration(game: Classic): number {
  const spd = game.speed ?? 1;
  const steps = game.turn.phase === 'MOVING' ? game.turn.movement.path.length : 0;
  return Math.max(9000, Math.round((3000 + steps * 350) / spd) + 2000);
}

function commit(room: Room, game: Classic, now: number): Room {
  const over = game.turn.phase === 'GAME_OVER';
  const duration = game.turn.phase === 'MOVING' ? movingDuration(game) : 30000;
  const deadline = now + duration;
  if (game.turn.phase === 'WAITING_DRAW')
    game = { ...game, turn: { phase: 'WAITING_DRAW', deadlineAt: deadline } };
  return {
    ...room,
    game_state: game,
    status: over ? 'GAME_OVER' : 'PLAYING',
    version: room.version + 1,
    deadline: over ? null : new Date(deadline).toISOString(),
  };
}

export function join(room: Room, profile: Profile, _character?: unknown): Room {
  if (room.member_ids.includes(profile.id)) return room;
  if (room.status !== 'LOBBY' || room.member_ids.length >= room.max_players)
    throw new Error('ห้องเต็มหรือเริ่มเกมแล้ว');
  const game = room.game_state;
  const color = pickUniquePawnColor(game.players.map((p) => p.character.color));
  const player = {
    ...game.players[0]!,
    id: profile.id,
    playerTag: profile.player_tag,
    displayName: profile.display_name,
    character: { id: profile.id, name: profile.display_name, color, shape: 'pawn' as const },
  };
  return {
    ...room,
    member_ids: [...room.member_ids, profile.id],
    version: room.version + 1,
    game_state: { ...game, players: [...game.players, player] },
  };
}

export function advance(room: Room, id: string, input: Input, now: number): Room {
  if (!room.member_ids.includes(id) || input.version !== room.version)
    throw new Error('สถานะห้องเปลี่ยนแล้ว กรุณาลองอีกครั้ง');
  const game = room.game_state;
  if (input.type === 'SET_SPEED') {
    if (room.host_id !== id) throw new Error('เฉพาะหัวหน้าห้องเท่านั้นที่ปรับความเร็วได้');
    if (!isGameSpeed(input.speed))
      throw new Error('ความเร็วไม่ถูกต้อง');
    const updatedGame = { ...game, speed: input.speed };
    const nextDeadline =
      updatedGame.turn.phase === 'MOVING' && room.deadline
        ? new Date(Math.max(Date.parse(room.deadline), now + movingDuration(updatedGame))).toISOString()
        : room.deadline;
    return {
      ...room,
      version: room.version + 1,
      deadline: nextDeadline,
      game_state: updatedGame,
    };
  }
  if (
    input.type === 'START_GAME' &&
    room.status === 'LOBBY' &&
    room.host_id === id &&
    room.member_ids.length >= 2
  ) {
    return commit(
      room,
      { ...game, currentPlayerId: room.member_ids[0]!, turn: { phase: 'WAITING_DRAW', deadlineAt: 0 } },
      now,
    );
  }
  if (room.status !== 'PLAYING' || game.currentPlayerId !== id || now >= Date.parse(room.deadline!))
    throw new Error('ยังไม่ถึงเทิร์นหรือหมดเวลาแล้ว');
  if (game.turn.phase === 'MOVING' && game.turn.auto && input.type === 'LAND') return timeout(room, now);
  const next = play(game, actionFor(game, input));
  if (next === game) throw new Error('ใช้คำสั่งนี้ไม่ได้');
  return commit(room, next, now);
}

// ให้เซิร์ฟเวอร์เล่นจนจบเทิร์นเมื่อหมดเวลา รวมถึงขายทรัพย์ชำระหนี้
export function timeout(room: Room, now: number): Room {
  let game = room.game_state;
  // แสดงหน้าไพ่และเส้นทางก่อนเดินต่อ แม้เจ้าของเทิร์นจะหลุดไปแล้ว
  if (game.turn.phase === 'WAITING_DRAW') {
    const drawn = play(game, { type: 'roll' });
    // เบิ้ลครั้งที่สามส่งเข้าเกาะทันทีโดยไม่มีแอนิเมชันเดิน
    if (drawn.turn.phase !== 'MOVING') return commit(room, drawn, now);
    const moving = commit(room, { ...drawn, turn: { ...drawn.turn, auto: true } }, now);
    const spd = room.game_state.speed ?? 1;
    const duration = Math.round((2500 + drawn.turn.movement.path.length * 320) / spd);
    return { ...moving, deadline: new Date(now + duration).toISOString() };
  }
  while (
    game.turnNumber === room.game_state.turnNumber &&
    game.turn.phase !== 'GAME_OVER' &&
    game.turn.phase !== 'WAITING_DRAW'
  ) {
    const before = game;
    switch (game.turn.phase) {
      case 'MOVING':
        game = play(game, { type: 'finish' });
        break;
      case 'CHOOSING_WARP':
        game = play(game, { type: 'choose', index: 0 });
        break;
      case 'RESOLVING_DEBT': {
        const player = current(game);
        const tile = game.board.find((t) => t.kind === 'PROPERTY' && t.ownerId === player.id);
        game = play(
          game,
          tile ? { type: 'sell', kind: 'PROPERTY', index: tile.index } : { type: 'bankrupt' },
        );
        break;
      }
      default:
        game = play(game, { type: 'pass' });
    }
    if (game === before) throw new Error('Invalid timeout state');
  }
  return commit(room, game, now);
}

export function migrate(room: Room, online: string[]) {
  const ids = room.member_ids;
  const start = ids.indexOf(room.host_id) + 1;
  const host = [...ids.slice(start), ...ids.slice(0, start)].find((id) => online.includes(id));
  if (!host || host === room.host_id) return room;
  return { ...room, host_id: host, version: room.version + 1 };
}
