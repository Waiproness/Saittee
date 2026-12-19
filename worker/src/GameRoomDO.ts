import type { Env } from './index';
import { icons, type Room, type Profile } from '../../src/types/room';
import { record } from '../../src/utils/editorData';
import { advance, join, migrate, timeout } from './roomEngine';

interface Attachment {
  user: Profile;
  joined: boolean;
}
interface Snapshot {
  room: Room;
  hostDue: number | null;
  syncDue: number | null;
}

export class GameRoomDO {
  private ctx: DurableObjectState;
  private env: Env;
  private state: Snapshot | null;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS snapshot(id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
    const row = sql.exec<{ data: string }>('SELECT data FROM snapshot WHERE id=1').toArray()[0];
    this.state = row ? JSON.parse(row.data) : null;
  }

  async fetch(request: Request) {
    if (request.method === 'POST') {
      const room: Room = await request.json();
      if (this.state) return new Response(null, { status: 409 });
      const result = await this.env.DB.prepare(
        `INSERT INTO rooms(id,room_code,room_name,host_id,board_id,deck_id,max_players,turn_limit)
       VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(room_code) DO NOTHING`,
      )
        .bind(
          crypto.randomUUID(),
          room.room_code,
          room.room_name,
          room.host_id,
          room.board_id,
          room.deck_id,
          room.max_players,
          room.turn_limit,
        )
        .run();
      if (!result.meta.changes) return new Response(null, { status: 409 });
      this.state = { room, hostDue: Date.now() + 15000, syncDue: null };
      this.save();
      return Response.json({ room_code: room.room_code }, { status: 201 });
    }
    const user: Profile = JSON.parse(decodeURIComponent(request.headers.get('X-Player')!));
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [user.id]);
    pair[1].serializeAttachment({ user, joined: false });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private sockets(exclude?: WebSocket) {
    return this.ctx
      .getWebSockets()
      .filter(
        (ws) => ws !== exclude && ws.readyState === 1 && (ws.deserializeAttachment() as Attachment).joined,
      );
  }
  private online(exclude?: WebSocket) {
    return [
      ...new Set(this.sockets(exclude).map((ws) => (ws.deserializeAttachment() as Attachment).user.id)),
    ];
  }
  private send(ws: WebSocket, data: string) {
    try {
      ws.send(data);
    } catch {
      ws.close(1011, 'Reconnect');
    }
  }
  private broadcast(exclude?: WebSocket, recipient?: WebSocket) {
    const { room } = this.state!;
    // ไม่เปิดเผยลำดับไพ่ในกองจั่ว
    const game = room.game_state;
    const deck = {
      ...game.deck,
      drawPile: [...game.deck.drawPile].sort((a, b) => a.steps - b.steps || a.id.localeCompare(b.id)),
    };
    const data = JSON.stringify({
      type: 'STATE_UPDATE',
      room: { ...room, game_state: { ...game, deck } },
      online: this.online(exclude),
      serverTime: Date.now(),
    });
    if (recipient) this.send(recipient, data);
    else for (const ws of this.sockets(exclude)) this.send(ws, data);
  }
  private save() {
    const state = this.state!;
    // เขียน snapshot ก่อนส่งผล และเลือกเวลาที่ใกล้ที่สุดจาก alarm เดียวของห้อง
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO snapshot VALUES(1,?)', JSON.stringify(state));
    const due = Math.min(
      state.hostDue ?? Infinity,
      state.syncDue ?? Infinity,
      state.room.deadline ? Date.parse(state.room.deadline) : Infinity,
    );
    if (Number.isFinite(due)) void this.ctx.storage.setAlarm(due);
    else void this.ctx.storage.deleteAlarm();
  }
  private update(room: Room, exclude?: WebSocket) {
    const s = this.state!;
    if (room.status !== s.room.status || room.host_id !== s.room.host_id || !room.member_ids.length)
      s.syncDue = Date.now();
    s.room = room;
    if (this.online(exclude).includes(room.host_id) || !room.member_ids.length) s.hostDue = null;
    else s.hostDue ??= Date.now() + 15000;
    this.save();
    this.broadcast(exclude);
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const attachment: Attachment = ws.deserializeAttachment();
    const { user } = attachment;
    try {
      if (!this.state || !this.state.room.member_ids.length)
        throw new Error('ไม่พบห้อง กรุณาตรวจรหัสอีกครั้ง');
      if (typeof message !== 'string' || message.length > 16384) throw new Error('ข้อความไม่ถูกต้อง');
      const input = record(JSON.parse(message));
      const { room } = this.state;
      if (input.type === 'JOIN_ROOM') {
        if (input.player_tag !== user.player_tag || input.room_code !== room.room_code)
          throw new Error('ข้อมูลผู้เล่นไม่ตรงกัน');
        const next = join(room, user, input.character);
        ws.serializeAttachment({ ...attachment, joined: true });
        this.update(next);
        return;
      }
      if (!attachment.joined || !room.member_ids.includes(user.id)) throw new Error('กรุณาเข้าห้องก่อน');
      if (input.type === 'SEND_EMOTE') {
        if (typeof input.icon === 'string' && icons.includes(input.icon)) {
          const data = JSON.stringify({ type: 'EMOTE', id: user.id, icon: input.icon });
          for (const peer of this.sockets()) this.send(peer, data);
        }
        return;
      }
      if (input.type === 'LEAVE_ROOM' && room.status !== 'PLAYING') {
        const ids = room.member_ids.filter((id) => id !== user.id);
        const players =
          room.status === 'LOBBY'
            ? room.game_state.players.filter((p) => p.id !== user.id)
            : room.game_state.players;
        for (const peer of this.ctx.getWebSockets(user.id)) {
          peer.serializeAttachment({ user, joined: false });
          this.send(peer, '{"type":"LEFT"}');
          peer.close(1000);
        }
        const host =
          room.host_id === user.id
            ? (ids.find((id) => this.online().includes(id)) ?? ids[0] ?? room.host_id)
            : room.host_id;
        this.update({
          ...room,
          member_ids: ids,
          host_id: host,
          version: room.version + 1,
          game_state: {
            ...room.game_state,
            players,
            currentPlayerId: room.status === 'LOBBY' ? host : room.game_state.currentPlayerId,
          },
        });
        return;
      }
      this.update(advance(room, user.id, input, Date.now()));
    } catch (error) {
      if (attachment.joined) this.broadcast(undefined, ws);
      this.send(
        ws,
        JSON.stringify({
          type: 'ERROR',
          error: error instanceof Error ? error.message : 'คำสั่งไม่ถูกต้อง',
          fatal: !attachment.joined,
        }),
      );
      if (!attachment.joined) ws.close(4003);
    }
  }

  webSocketClose(ws: WebSocket) {
    if (this.state && (ws.deserializeAttachment() as Attachment)?.joined) this.update(this.state.room, ws);
  }
  webSocketError(ws: WebSocket) {
    this.webSocketClose(ws);
  }

  async alarm() {
    const s = this.state;
    if (!s) return;
    const now = Date.now();
    let room = s.room;
    if (s.hostDue !== null && s.hostDue <= now) {
      const online = this.online();
      if (!online.includes(room.host_id)) room = migrate(room, online);
      s.hostDue = null;
    }
    if (room.deadline && Date.parse(room.deadline) <= now) room = timeout(room, now);
    if (room !== s.room) this.update(room);
    if (s.syncDue !== null && s.syncDue <= Date.now()) {
      // D1 เก็บข้อมูลค้นหาห้องเท่านั้น ลองอีกครั้งเมื่อเขียนไม่สำเร็จ
      s.syncDue = Date.now() + 5000;
      this.save();
      const status = room.status === 'LOBBY' ? 'waiting' : room.status.toLowerCase();
      await this.env.DB.prepare('UPDATE rooms SET host_id=?,status=? WHERE room_code=?')
        .bind(room.host_id, room.member_ids.length ? status : 'closed', room.room_code)
        .run();
      if (
        s.room.host_id === room.host_id &&
        s.room.status === room.status &&
        s.room.member_ids.length === room.member_ids.length
      )
        s.syncDue = null;
    }
    this.save();
  }
}
