import { useCallback, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Vector3 } from 'three';
import { OrbitControls } from '@react-three/drei';
import { PlayerPawn } from '../components/3d/PlayerPawn';
import { Field } from '../components/editor/EditorControls';
import { ensureProfile, errorText, api, resumeKey } from '../lib/api';
import { type Connection, useRoomSync } from '../hooks/useRoomSync';
import { makeClassicBoard, importClassicBoard, parseCharacter, parseDeck, themes } from '../utils/editorData';
import { readLibrary } from '../utils/customLibrary';
import { sampleCards } from '../utils/sandbox';
import type { BoardTemplate, Character, EventCard, GameSpeed } from '../types/game';
import type { Profile } from '../types/room';
import { RoomGame } from './RoomGame';
import { useTheme } from '../utils/theme';
import { Gauge, Moon, Sun } from 'lucide-react';
import '../online.css';

const SPEEDS: readonly GameSpeed[] = [1, 1.5, 2];

const tracking = new Vector3();
function Lineup({ characters }: { characters: readonly Character[] }) {
  return (
    <div className="lineup">
      <Canvas
        camera={{ position: [0, 1.5, Math.max(3, characters.length * 1.1)], fov: 34 }}
        dpr={[1, 1.5]}
        fallback={<p>เปิด WebGL 2 เพื่อดูตัวละคร 3D</p>}
      >
        <ambientLight intensity={1.5} />
        <directionalLight position={[3, 6, 4]} intensity={2} />
        {characters.map((character, i) => (
          <group key={i} position-x={(i - (characters.length - 1) / 2) * 1.22}>
            <mesh position-y={-0.04}>
              <cylinderGeometry args={[0.52, 0.57, 0.14, 32]} />
              <meshStandardMaterial color="#ffd442" />
            </mesh>
            <PlayerPawn
              shape={character.shape}
              color={character.color}
              tracking={tracking}
              active={false}
              position={[0, 0, 0]}
              offset={[0, 0]}
              pathCoords={[]}
              onMoveComplete={() => {}}
            />
          </group>
        ))}
        <OrbitControls target={[0, 0.55, 0]} enablePan={false} minDistance={2} maxDistance={10} />
      </Canvas>
    </div>
  );
}

interface Item<T> {
  cloudId?: string;
  name: string;
  data: T;
}
interface Library {
  characters: Item<Character>[];
  boards: Item<BoardTemplate>[];
  decks: Item<EventCard[]>[];
}

async function libraryFor(): Promise<Library> {
  type CloudItem = { id: string; name: string; data: unknown };
  const [characters, boards, decks] = await Promise.all([
    api<CloudItem[]>('characters'),
    api<CloudItem[]>('boards'),
    api<CloudItem[]>('decks'),
  ]);
  const library: Library = {
    characters: characters.map((item) => ({ name: item.name, data: parseCharacter(item.data) })),
    boards: boards.map((item) => ({
      name: item.name,
      cloudId: item.id,
      data: importClassicBoard(item.data),
    })),
    decks: decks.map((item) => ({ name: item.name, cloudId: item.id, data: parseDeck(item.data) })),
  };
  const local = <T,>(item: Item<T>) => ({ name: item.name + ' (เครื่องนี้)', data: item.data });
  library.characters.unshift(...readLibrary('character').map(local));
  library.boards.unshift(...readLibrary('board').map(local));
  library.decks.unshift(...readLibrary('deck').map(local));
  for (const theme of themes) library.boards.push({ name: theme, data: makeClassicBoard(theme) });
  library.decks.push({ name: 'Campus Go!', data: sampleCards });
  for (const [shape, color, name] of [
    ['pawn', '#fa5269', 'มะลิ'],
    ['robot', '#358aff', 'ทะเล'],
    ['duck', '#ffac21', 'มะม่วง'],
    ['capsule', '#29bf83', 'ใบเตย'],
  ] as const) {
    library.characters.push({ name, data: { id: shape, shape, color, name } });
  }
  return library;
}

function RoomView({
  initial,
  profile,
  leave,
}: {
  initial: Connection;
  profile: Profile;
  leave: (error?: string) => void;
}) {
  const sync = useRoomSync(profile, initial, leave);
  const [theme, toggleTheme] = useTheme();
  const { room, online, pending, send } = sync;
  if (!room)
    return (
      <main className="studio min-h-dvh p-8">
        <p role="status">กำลังเชื่อมต่อห้อง {initial.code}…</p>
        <button
          onClick={() => {
            localStorage.removeItem(resumeKey);
            leave();
          }}
        >
          กลับล็อบบี้
        </button>
      </main>
    );
  const game = room.game_state;
  const host = profile.id === room.host_id;
  const speed: GameSpeed = game.speed ?? 1;
  return (
    <>
      {game.turn.phase === 'LOBBY' ? (
        <main className="studio min-h-dvh">
          <section className="lobby-shell mx-auto">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <h1>{room.room_name}</h1>
              <button
                type="button"
                className="inline-flex items-center gap-2"
                onClick={toggleTheme}
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                {theme === 'dark' ? 'โทนสว่าง' : 'โทนมืด'}
              </button>
            </div>
            <div className="flex flex-wrap justify-between items-center gap-3 my-5">
              <h2>
                Room Code <span className="room-code">{room.room_code}</span>
              </h2>
              <p>
                {game.players.length}/{room.max_players} คน •{' '}
                {room.turn_limit ? room.turn_limit + ' รอบ' : 'Last Man Standing'} • ⚡ {speed}x
              </p>
            </div>
            <Lineup characters={game.players.map((player) => player.character)} />
            <ul className="studio-pane my-4">
              {game.players.map((player) => (
                <li key={player.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {player.displayName} #{player.playerTag} {player.id === room.host_id && '• Host'}{' '}
                    {player.id === profile.id && '(คุณ)'}
                  </span>
                  <span>{online.includes(player.id) ? 'ออนไลน์' : 'กำลังเชื่อมต่อ'}</span>
                </li>
              ))}
            </ul>
            <div className="studio-pane my-4 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Gauge size={18} /> ความเร็วเกม: {speed}x
                {!host && <small className="opacity-75">(ปรับได้เฉพาะหัวหน้าห้อง)</small>}
              </span>
              {host && (
                <div className="flex gap-2">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={pending}
                      aria-pressed={speed === s}
                      onClick={() => void send('speed', { speed: s })}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              {host ? (
                <button
                  className="studio-primary"
                  disabled={pending || game.players.length < 2}
                  onClick={() => send('start')}
                >
                  เริ่มเกม
                </button>
              ) : (
                <p>รอโฮสต์เริ่มเกม</p>
              )}
              <button disabled={pending} onClick={() => send('leave')}>
                ออกจากห้อง
              </button>
            </div>
          </section>
        </main>
      ) : (
        <RoomGame {...sync} room={room} userId={profile.id} />
      )}
      {(!sync.connected || sync.error) && (
        <div className="sync-status" role="status">
          {sync.error || 'กำลังเชื่อมต่อ Realtime อีกครั้ง…'}
          <button onClick={() => location.reload()}>โหลดใหม่</button>
        </div>
      )}
    </>
  );
}

export function LobbyPage() {
  const [theme, toggleTheme] = useTheme();
  const [profile, setProfile] = useState<Profile>();
  const [library, setLibrary] = useState<Library>();
  const [room, setRoom] = useState<Connection>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('Campus Go!');
  const [display, setDisplay] = useState('');
  const [character, setCharacter] = useState(0);
  const [board, setBoard] = useState(0);
  const [deck, setDeck] = useState(0);
  const [capacity, setCapacity] = useState(4);
  const [limit, setLimit] = useState(15);
  useEffect(() => {
    let stopped = false;
    async function init() {
      const user = await ensureProfile();
      if (stopped) return;
      setProfile(user);
      setDisplay(user.display_name);
      const resume = localStorage.getItem(resumeKey);
      if (resume) {
        let saved: unknown;
        try {
          saved = JSON.parse(resume);
        } catch {
          localStorage.removeItem(resumeKey);
        }
        if (
          saved &&
          typeof saved === 'object' &&
          'player_tag' in saved &&
          saved.player_tag === user.player_tag &&
          'room_code' in saved &&
          typeof saved.room_code === 'string' &&
          /^\d{6}$/.test(saved.room_code)
        ) {
          setRoom({ code: saved.room_code });
        }
      }
      const items = await libraryFor();
      if (!stopped) setLibrary(items);
    }
    void init().catch((reason) => {
      if (!stopped) setError(errorText(reason));
    });
    return () => {
      stopped = true;
    };
  }, []);

  async function enter(action: 'create' | 'join') {
    if (!profile || !library || busy) return;
    setBusy(true);
    setError('');
    try {
      const user = await api<Profile>('profiles', { display_name: display.trim() }, 'PUT');
      setProfile(user);
      const pawn = library.characters[character]!.data;
      const roomCode =
        action === 'join'
          ? code
          : (
              await api<{ room_code: string }>('rooms', {
                name,
                capacity,
                limit,
                character: pawn,
                board_id: library.boards[board]!.cloudId,
                deck_id: library.decks[deck]!.cloudId,
                board: library.boards[board]!.data,
                cards: library.decks[deck]!.data,
              })
            ).room_code;
      setRoom({ code: roomCode, character: pawn });
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  }
  const leave = useCallback((reason?: string) => {
    setRoom(undefined);
    setError(reason ?? '');
  }, []);
  if (profile && room) return <RoomView profile={profile} initial={room} leave={leave} />;
  return (
    <main className="studio min-h-dvh">
      <div className="studio-shell mx-auto">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1>เล่นกับเพื่อน</h1>
          <nav className="flex flex-wrap gap-2">
            <button
              type="button"
              className="inline-flex items-center gap-2"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              {theme === 'dark' ? 'โทนสว่าง' : 'โทนมืด'}
            </button>
            <a className="studio-link" href="#studio">
              Studio
            </a>
            <a className="studio-link" href="#game">
              เล่นออฟไลน์
            </a>
          </nav>
        </header>
        <>
          {error && (
            <p role="alert" className="studio-warning my-4">
              {error} <button onClick={() => location.reload()}>ลองใหม่</button>
            </p>
          )}
          {!library && !error && <p role="status">กำลังโหลดข้อมูลผู้เล่น…</p>}
          {library && profile && (
            <div className="lobby-columns grid gap-5 mt-6">
              <section className="studio-pane grid content-start gap-4">
                <h2>Player ID #{profile.player_tag}</h2>
                <Lineup characters={[library.characters[character]!.data]} />
                <Field name="ชื่อที่แสดง">
                  <input
                    required
                    maxLength={32}
                    value={display}
                    onChange={(e) => setDisplay(e.target.value)}
                  />
                </Field>
                <Field name="ตัวละคร">
                  <select value={character} onChange={(e) => setCharacter(Number(e.target.value))}>
                    {library.characters.map((item, i) => (
                      <option key={i} value={i}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </section>
              <div className="grid gap-4 content-start">
                <form
                  className="studio-pane grid gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void enter('join');
                  }}
                >
                  <Field name="Room Code">
                    <input
                      required
                      pattern="[0-9]{6}"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="รหัสห้อง 6 หลัก"
                      value={code}
                      onChange={(e) => setCode(e.target.value.trim().toUpperCase())}
                    />
                  </Field>
                  <button disabled={busy || !display.trim()}>เข้าร่วมห้อง</button>
                </form>
                <form
                  className="studio-pane grid gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void enter('create');
                  }}
                >
                  <Field name="ชื่อห้อง">
                    <input required maxLength={48} value={name} onChange={(e) => setName(e.target.value)} />
                  </Field>
                  <Field name="กระดาน 32 ช่อง">
                    <select value={board} onChange={(e) => setBoard(Number(e.target.value))}>
                      {library.boards.map((item, i) => (
                        <option key={i} value={i}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field name="สำรับเหตุการณ์">
                    <select value={deck} onChange={(e) => setDeck(Number(e.target.value))}>
                      {library.decks.map((item, i) => (
                        <option key={i} value={i}>
                          {item.name} ({item.data.length} ใบ)
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field name="จำนวนผู้เล่น">
                      <select value={capacity} onChange={(e) => setCapacity(Number(e.target.value))}>
                        {[2, 3, 4].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </Field>
                    <Field name="จบเกม">
                      <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                        <option value={15}>15 รอบ</option>
                        <option value={20}>20 รอบ</option>
                        <option value={0}>Last Man Standing</option>
                      </select>
                    </Field>
                  </div>
                  <button className="studio-primary" disabled={busy || !name.trim() || !display.trim()}>
                    สร้างห้อง
                  </button>
                </form>
              </div>
            </div>
          )}
        </>
      </div>
    </main>
  );
}
