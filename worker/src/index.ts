import type { Profile, Room } from '../../src/types/room';
import { optionalImage, parseCharacter, record } from '../../src/utils/editorData';
import { createClassic } from '../../src/utils/classicSandbox';
import { ApiError, boardInput, checked, deckInput, label, library, readItems } from './library';
export { GameRoomDO } from './GameRoomDO';

export interface Env {
  DB: D1Database;
  ASSETS_BUCKET?: R2Bucket;
  GAME_ROOM: DurableObjectNamespace;
}
type Body = Record<string, unknown>;
async function hash(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
async function session(req: Request, db: D1Database, cookie: string) {
  const token = req.headers
    .get('Cookie')
    ?.split(/;\s*/)
    .find((v) => v.startsWith(cookie + '='))
    ?.slice(cookie.length + 1);
  if (!token) return null;
  return db
    .prepare('SELECT id,player_tag,display_name,avatar_url FROM profiles WHERE session_hash=?')
    .bind(await hash(token))
    .first<Profile>();
}
async function profileResponse(
  db: D1Database,
  user: Profile | null,
  body: Body,
  cookie: string,
  secure: boolean,
) {
  const id = user?.id ?? crypto.randomUUID();
  const player_tag = user?.player_tag ?? crypto.randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
  const display_name =
    body.display_name === undefined
      ? (user?.display_name ?? 'ผู้เล่น ' + player_tag.slice(0, 4))
      : label(body.display_name, 32);
  const avatar_url =
    body.avatar_url === undefined
      ? (user?.avatar_url ?? null)
      : checked(() => optionalImage('imageUrl', body.avatar_url ?? '').imageUrl ?? null);
  const profile = { id, player_tag, display_name, avatar_url };
  if (user) {
    if (user.display_name !== display_name || user.avatar_url !== avatar_url)
      await db
        .prepare('UPDATE profiles SET display_name=?,avatar_url=? WHERE id=?')
        .bind(display_name, avatar_url, id)
        .run();
    return Response.json(profile);
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  await db
    .prepare('INSERT INTO profiles(id,player_tag,display_name,avatar_url,session_hash) VALUES(?,?,?,?,?)')
    .bind(id, player_tag, display_name, avatar_url, await hash(token))
    .run();
  return Response.json(profile, {
    headers: {
      'Set-Cookie':
        cookie +
        '=' +
        token +
        '; Path=/api; HttpOnly; SameSite=Strict; Max-Age=31536000' +
        (secure ? '; Secure' : ''),
    },
  });
}

async function upload(req: Request, env: Env) {
  const max = env.ASSETS_BUCKET ? 2 * 1024 * 1024 : 900 * 1024;
  if (Number(req.headers.get('Content-Length')) > max + 8192)
    throw new ApiError(env.ASSETS_BUCKET ? 'รูปใหญ่เกิน 2 MB' : 'รูปใหญ่เกิน 900 KB', 413);
  const file = req.headers.get('Content-Type')?.startsWith('multipart/form-data')
    ? (await req.formData()).get('file')
    : await req.blob();
  if (!file || typeof file === 'string' || !file.size || file.size > max)
    throw new ApiError(env.ASSETS_BUCKET ? 'กรุณาเลือกรูปไม่เกิน 2 MB' : 'กรุณาเลือกรูปไม่เกิน 900 KB', 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = new TextDecoder().decode(bytes.subarray(0, 12));
  const type =
    magic.startsWith('RIFF') && magic.slice(8) === 'WEBP'
      ? 'image/webp'
      : bytes[0] === 137 && magic.slice(1, 4) === 'PNG'
        ? 'image/png'
        : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
          ? 'image/jpeg'
          : null;
  if (!type || type !== file.type) throw new ApiError('รองรับ WebP, PNG และ JPEG', 415);
  const key = crypto.randomUUID();
  if (env.ASSETS_BUCKET) await env.ASSETS_BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
  else await env.DB.prepare('INSERT INTO assets(id,content_type,data) VALUES(?,?,?)').bind(key, type, bytes).run();
  return Response.json({ url: '/api/assets/' + key });
}

async function createRoom(env: Env, user: Profile, b: Body) {
  const name = label(b.name ?? b.room_name);
  const capacity = b.capacity ?? b.max_players ?? 4;
  const limit = b.limit ?? b.turn_limit ?? 20;
  if ((capacity !== 2 && capacity !== 3 && capacity !== 4) || (limit !== 0 && limit !== 15 && limit !== 20))
    throw new ApiError('จำนวนผู้เล่นหรือรอบไม่ถูกต้อง');
  const boardId = b.board_id == null ? null : label(b.board_id);
  const deckId = b.deck_id == null ? null : label(b.deck_id);
  const board = boardId ? (await readItems(env.DB, 'boards', user.id, boardId))[0]?.data : b.board;
  const cards = deckId ? (await readItems(env.DB, 'decks', user.id, deckId))[0]?.data : b.cards;
  const setup = checked(() => ({
    board: boardInput(board, name),
    deck: deckInput(cards),
    character: parseCharacter(b.character),
  }));
  const game = createClassic(2, limit, setup);
  const host = {
    ...game.players[0]!,
    id: user.id,
    playerTag: user.player_tag,
    displayName: user.display_name,
  };
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900000));
    const room: Room = {
      room_name: name,
      room_code: code,
      board_id: boardId,
      deck_id: deckId,
      host_id: user.id,
      member_ids: [user.id],
      max_players: capacity,
      turn_limit: limit,
      version: 1,
      deadline: null,
      status: 'LOBBY',
      game_state: { ...game, players: [host], currentPlayerId: user.id, turn: { phase: 'LOBBY' } },
    };
    const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
    const response = await stub.fetch('https://internal/create', {
      method: 'POST',
      body: JSON.stringify(room),
    });
    if (response.status !== 409) return response;
  }
  throw new ApiError('กรุณาลองสร้างห้องอีกครั้ง', 503);
}

async function route(req: Request, env: Env) {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;
  const origin = req.headers.get('Origin');
  if (origin && origin !== url.origin) throw new ApiError('Origin ไม่ถูกต้อง', 403);
  const asset = path.match(/^\/api\/assets\/([a-f0-9-]+)$/);
  if (asset && method === 'GET') {
    const obj = env.ASSETS_BUCKET ? await env.ASSETS_BUCKET.get(asset[1]!) : null;
    if (obj) {
      return new Response(obj.body, {
        headers: {
          'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    const row = await env.DB.prepare('SELECT content_type,data FROM assets WHERE id=?')
      .bind(asset[1]!)
      .first<{ content_type: string; data: ArrayBuffer | Uint8Array | number[] }>();
    if (!row) throw new ApiError('ไม่พบรูป', 404);
    return new Response(new Uint8Array(row.data), {
      headers: {
        'Content-Type': row.content_type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  const seat = url.searchParams.get('seat') ?? '1';
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(seat)) throw new ApiError('seat ไม่ถูกต้อง');
  const cookie = 'saittee_' + seat;
  const user = await session(req, env.DB, cookie);
  if (path === '/api/upload' && method === 'POST' && user) return upload(req, env);
  const raw = method === 'GET' ? '' : await req.text();
  if (new TextEncoder().encode(raw).length > 350000) throw new ApiError('ข้อมูลใหญ่เกินกำหนด', 413);
  const body = checked(() => record(raw ? JSON.parse(raw) : {}));
  if (method === 'POST' && path === '/api/auth/guest')
    return profileResponse(env.DB, user, body, cookie, url.protocol === 'https:');
  if (!user) throw new ApiError('กรุณาเข้าสู่ระบบใหม่', 401);
  if (path === '/api/profiles') {
    if (method === 'GET') return Response.json(user);
    if (method === 'PUT' || method === 'POST')
      return profileResponse(env.DB, user, body, cookie, url.protocol === 'https:');
  }
  const [, kind, id] = path.match(/^\/api\/(boards|characters|decks)(?:\/([\w-]+))?$/) ?? [];
  if (kind === 'boards' || kind === 'characters' || kind === 'decks') {
    const key =
      id ??
      url.searchParams.get('id') ??
      (method !== 'POST' && typeof body.id === 'string' ? body.id : undefined);
    return library(env.DB, user.id, kind, method, body, key, url.searchParams.get('public') === '1');
  }
  if (path === '/api/rooms' && method === 'POST') return createRoom(env, user, body);
  const code = path.match(/^\/api\/rooms\/(\d{6})\/ws$/)?.[1];
  if (code && method === 'GET') {
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      throw new ApiError('WebSocket required', 426);
    const headers = new Headers(req.headers);
    headers.delete('Cookie');
    headers.set('X-Player', encodeURIComponent(JSON.stringify(user)));
    return env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code)).fetch('https://internal/ws', { headers });
  }
  throw new ApiError('ไม่พบ API', 404);
}
export default {
  async fetch(req: Request, env: Env) {
    try {
      return await route(req, env);
    } catch (error) {
      if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status });
      console.error(error);
      return Response.json({ error: 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่' }, { status: 500 });
    }
  },
};
