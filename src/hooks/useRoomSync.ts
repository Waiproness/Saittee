import { useEffect, useRef, useState } from 'react';
import { resumeKey, seatQuery } from '../lib/api';
import { commands, icons, type Profile, type Room, type SendAction } from '../types/room';
import type { Character } from '../types/game';

export interface Connection {
  code: string;
  character?: Character;
}
type Event =
  | { type: 'STATE_UPDATE'; room: Room; online: string[]; serverTime: number }
  | { type: 'ERROR'; error: string; fatal: boolean }
  | { type: 'LEFT' }
  | { type: 'EMOTE'; id: string; icon: string };

export function useRoomSync(profile: Profile, connection: Connection, onLeave: (error?: string) => void) {
  const [room, setRoom] = useState<Room>();
  const [online, setOnline] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [emote, setEmote] = useState<{ id: string; icon: string } | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const skew = useRef(0);
  const lock = useRef(false);

  useEffect(() => {
    if (!emote) return;
    const timer = setTimeout(() => setEmote(null), 2200);
    return () => clearTimeout(timer);
  }, [emote]);
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now() + skew.current), 500);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    let stopped = false;
    let retries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const { code, character } = connection;
    function connect() {
      if (stopped) return;
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(protocol + '//' + location.host + '/api/rooms/' + code + '/ws' + seatQuery);
      socket.current = ws;
      ws.onopen = () =>
        ws.send(
          JSON.stringify({ type: 'JOIN_ROOM', room_code: code, player_tag: profile.player_tag, character }),
        );
      ws.onmessage = (event) => {
        if (stopped || ws !== socket.current) return;
        const data: Event = JSON.parse(event.data);
        if (data.type === 'EMOTE') {
          setEmote({ id: data.id, icon: data.icon });
          return;
        }
        lock.current = false;
        setPending(false);
        if (data.type === 'LEFT' || (data.type === 'ERROR' && data.fatal)) {
          stopped = true;
          sessionStorage.removeItem(resumeKey);
          ws.close();
          onLeave(data.type === 'ERROR' ? data.error : undefined);
        } else if (data.type === 'ERROR') {
          setError(data.error);
        } else {
          setConnected(true);
          setError('');
          retries = 0;
          skew.current = data.serverTime - Date.now();
          setNow(data.serverTime);
          setRoom((prev) => (prev && prev.version >= data.room.version ? prev : data.room));
          setOnline(data.online);
          sessionStorage.setItem(
            resumeKey,
            JSON.stringify({ player_tag: profile.player_tag, room_code: code }),
          );
        }
      };
      ws.onclose = () => {
        if (stopped || socket.current !== ws) return;
        setConnected(false);
        if (retries >= 4 && !sessionStorage.getItem(resumeKey)) {
          stopped = true;
          onLeave('เชื่อมต่อห้องไม่ได้ กรุณาลองอีกครั้ง');
          return;
        }
        timer = setTimeout(connect, Math.min(1000 * 2 ** retries++, 15000));
      };
    }
    function reconnect() {
      if (socket.current?.readyState === WebSocket.CLOSED) {
        clearTimeout(timer);
        connect();
      }
    }
    connect();
    window.addEventListener('online', reconnect);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('online', reconnect);
      socket.current?.close();
    };
  }, [connection, profile, onLeave]);

  const send: SendAction = async (command, args = {}) => {
    const ws = socket.current;
    if (!room || lock.current || !connected || ws?.readyState !== WebSocket.OPEN) return;
    const type = command === 'draw' && args.direction ? 'USE_HELPER' : commands[command];
    lock.current = true;
    setPending(true);
    setError('');
    ws.send(JSON.stringify({ ...args, type, version: room.version }));
  };
  function react(icon: string) {
    if (icons.includes(icon) && socket.current?.readyState === WebSocket.OPEN)
      socket.current.send(JSON.stringify({ type: 'SEND_EMOTE', icon }));
  }
  const seconds = room?.deadline ? Math.max(0, Math.ceil((Date.parse(room.deadline) - now) / 1000)) : 0;
  return { room, online, error, connected, pending: pending || !connected, seconds, send, react, emote };
}
