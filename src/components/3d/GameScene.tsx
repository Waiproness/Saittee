import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, OrbitControls } from '@react-three/drei';
import { MathUtils, OrthographicCamera, Vector3 } from 'three';
import type { TileData as Original } from '../../types/legacy';
import type { TileData as ClassicTile } from '../../types/game';
import type { Classic } from '../../utils/classicSandbox';
import { getBoardLayout as getClassicLayout } from '../../utils/boardLayout';
type TileData = Original | ClassicTile;
import type { TilePlacement } from '../../utils/boardLayout';
import { getBoardLayout } from '../../utils/legacyBoard';
import type { Sandbox } from '../../utils/sandbox';
import type { OnlineGame } from '../../types/room';
import { BoardTile } from './BoardTile';
import { Scenery, CashStacks } from './Scenery';
import { PlayerPawn } from './PlayerPawn';
import { CardDeck3D } from './CardDeck3D';

type Point = TilePlacement['position'];
const originalLayout = getBoardLayout();
const classicLayout = getClassicLayout();
const idle: Point[] = [];
const origin = new Vector3();
const originalView = new Vector3(7,21,18);
const diamond = new Vector3(19,23,19);
const offsets: [number,number][] = [[-.45,.28],[.45,.28],[-.45,-.56],[.45,-.56]];

function pawnOffset(game: Sandbox | OnlineGame | Classic, playerId: string, index: number): [number,number] {
  const occupants = game.players.filter((p) => p.status === 'ACTIVE' && (p.position === index || p.id === playerId));
  const tile = game.board[index]!;
  const hasModel = tile.kind === 'PROPERTY' ? tile.level > 0 : tile.kind !== 'START';
  if (occupants.length === 1) return [0,hasModel ? .48 : .18];
  const slot = occupants.findIndex((p) => p.id === playerId);
  const [x,z] = offsets[slot]!;
  return hasModel ? [x * 1.43,z+.37] : [x,z];
}

interface SceneProps {
  game: Sandbox | OnlineGame | Classic;
  onReady?: () => void;
  emote?: {id:string;icon:string} | null;
  selected: number | null;
  onSelect: (tile: TileData) => void;
  onMoveComplete: () => void;
  onDraw: () => void;
  onReveal: () => void;
  revealing: boolean;
  follow: boolean;
}

function CameraDirector({ tracking, moving, locked, classic }: { classic:boolean; tracking: Vector3; moving: boolean; locked: boolean }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null!);
  const camera = useThree((state) => state.camera as OrthographicCamera);
  const { width, height } = useThree((state) => state.size);
  const verticalMargin = height <= 560 ? 116 : width < 760 ? 255 : 190;
  const overview=classic?diamond:originalView;
  const zoom = classic ? Math.max(1, Math.min((width-100)/26.5,(height-142)/17.6)) : Math.max(1, Math.min((width - 24) / 16.6, (height - verticalMargin) / 13.4));
  const returning = useRef(false);
  const goal = useMemo(() => new Vector3(), []);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  useLayoutEffect(() => {
    camera.zoom = zoom;
    camera.position.copy(overview);
    controls.current.target.set(0,0,0);
    camera.updateProjectionMatrix();
    controls.current.update();
  }, [zoom,camera,overview]);
  useFrame((_,delta) => {
    if (!moving && !returning.current) return;
    const target = controls.current.target;
    const blend = reduced ? 1 : 1 - Math.exp(-6 * delta);
    // ติดตามตำแหน่งบนพื้น เพื่อตัดอาการกล้องกระเด้งตามการกระโดด
    if (moving) goal.set(tracking.x,0,tracking.z);
    else goal.copy(origin);
    target.lerp(goal,blend);
    const desiredZoom = zoom * (moving ? 1.72 : 1);
    camera.zoom = MathUtils.lerp(camera.zoom,desiredZoom,blend);
    camera.position.lerp(goal.add(overview),blend);
    returning.current = moving || target.lengthSq() > .0001 || Math.abs(camera.zoom-zoom) > .05;
    if (!returning.current) {
      camera.zoom = zoom;
      camera.position.copy(overview);
      target.copy(origin);
    }
    camera.updateProjectionMatrix();
    controls.current.update();
  });
  return <OrbitControls ref={controls} enabled={!locked} enablePan={false} enableDamping
    minZoom={zoom*.73} maxZoom={zoom*2.3} minPolarAngle={.03} maxPolarAngle={1.22} />;
}

function Board({ onReady, game, emote, revealing, follow, selected, onSelect, onMoveComplete, onDraw, onReveal }: SceneProps) {
  useEffect(()=>{ onReady?.(); },[onReady]);
  const tracking = useMemo(() => new Vector3(), []);
  const classic = game.board.length===classicLayout.length;
  const speed = 'speed' in game && game.speed ? game.speed : 1;
  const layout=classic?classicLayout:originalLayout;
  const turn = game.turn;
  const playing = turn.phase === 'MOVING';
  const moving = playing && !revealing;
  const latestGame = useRef(game);
  latestGame.current = game;
  const pathKey = playing ? `${game.turnNumber}:${game.currentPlayerId}` : '';
  const path = useMemo(() => {
    const currentGame = latestGame.current;
    const currentTurn = currentGame.turn;
    if (currentTurn.phase !== 'MOVING' || revealing) return idle;
    // คิดตำแหน่งลงพื้นให้เหมือนตำแหน่งยืนหลังจบเทิร์น และไม่รีเซ็ตเส้นทางเมื่อเปลี่ยนความเร็วระหว่างเดิน
    return currentTurn.movement.path.map((index): Point => {
      const [x,y,z] = layout[index]!.position;
      const [dx,dz] = pawnOffset(currentGame, currentGame.currentPlayerId, index);
      return [x+dx, y, z+dz];
    });
  }, [pathKey, revealing, layout]);
  return <>
    <ambientLight intensity={.64} />
    <hemisphereLight args={['#fffdf1','#adcffa',.72]} />
    <directionalLight castShadow position={[-6,15,6]} intensity={1.95}
      shadow-mapSize={[2048,2048]} shadow-bias={-.0004} shadow-normalBias={.018}
      shadow-camera-left={-19} shadow-camera-right={19} shadow-camera-top={19} shadow-camera-bottom={-19} />
    <Environment preset="city" extensions={(loader) => loader.setPath('/')} environmentIntensity={.36} />
    <Scenery classic={classic} />
    {classic && game.players.map((p,i)=><CashStacks key={p.id} seat={i} cash={p.cash} color={p.character.color}/> )}
    {game.board.map((tile) => <BoardTile key={tile.index} tile={tile}
      position={layout[tile.index]!.position} selected={tile.index === selected} onClick={onSelect}
      ownerColor={tile.kind === 'PROPERTY' ? game.players.find((p) => p.id === tile.ownerId)?.character.color : undefined} />)}
    {game.players.map((player) => {
      if (player.status === 'BANKRUPT') return null;
      const active = player.id === game.currentPlayerId;
      const offset = pawnOffset(game, player.id, player.position);
      return <PlayerPawn emote={emote?.id===player.id?emote.icon:undefined} key={player.id} color={player.character.color} offset={offset}
        shape={player.character.shape} speed={speed}
        position={layout[player.position]!.position} active={active} tracking={tracking}
        pathCoords={active ? path : idle} onMoveComplete={onMoveComplete} />;
    })}
    <CardDeck3D classic={classic} speed={speed} card={playing && revealing ? turn.card : null} onDraw={onDraw} onReveal={onReveal} />
    <CameraDirector classic={classic} tracking={tracking} moving={follow && moving} locked={playing} />
  </>;
}

export function GameScene(props: SceneProps) {
  return <Canvas flat orthographic shadows dpr={[1,2]} camera={{ position: props.game.board.length===32?diamond:originalView, near: .1, far: 90 }}
    gl={{ antialias: true, alpha: true }} fallback={<p>กรุณาเปิด WebGL 2 เพื่อเล่นเกม</p>}>
    <Suspense fallback={null}><Board {...props} /></Suspense>
  </Canvas>;
}
