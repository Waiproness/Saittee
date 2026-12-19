import { Html } from '@react-three/drei';
import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, MathUtils, Vector3 } from 'three';
import type { TilePlacement } from '../../utils/boardLayout';
import type { Character } from '../../types/game';

type Point = TilePlacement['position'];
interface PawnProps {
  color: string;
  shape?: Character['shape'];
  position: Point;
  offset: [number, number];
  pathCoords: readonly Point[];
  active: boolean;
  emote?: string | undefined;
  tracking: Vector3;
  speed?: number;
  onMoveComplete: () => void;
}

const HOP_HEIGHT = .92;
const HOP_SECONDS = .31;

export function PlayerPawn({ emote, color, shape = 'pawn', position, offset, pathCoords, active, tracking, speed = 1, onMoveComplete }: PawnProps) {
  const pawn = useRef<Group>(null!);
  const body = useRef<Group>(null!);
  const elapsed = useRef(0);
  const complete = useRef(false);
  const [dx,dz] = offset;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  useLayoutEffect(() => {
    elapsed.current = 0;
    complete.current = false;
    pawn.current.position.set(position[0]+dx, .055, position[2]+dz);
    if (active) tracking.copy(pawn.current.position);
  }, [position, pathCoords, active, tracking, dx, dz]);

  useFrame(({ clock }, delta) => {
    if (!pathCoords.length || complete.current) {
      body.current.scale.y = reduced ? 1 : 1 + Math.sin(clock.elapsedTime * 3.5 + dx) * .035;
      return;
    }
    // จำกัดเดลตาเมื่อกลับจากแท็บอื่น เพื่อให้เห็นทุกก้าว
    elapsed.current += Math.min(delta, .08) * speed;
    const progress = elapsed.current / (reduced ? .09 : HOP_SECONDS);
    const step = Math.min(Math.floor(progress), pathCoords.length-1);
    const t = Math.min(1, progress-step);
    const fromX = pathCoords[step-1]?.[0] ?? position[0]+dx;
    const fromZ = pathCoords[step-1]?.[2] ?? position[2]+dz;
    const to = pathCoords[step]!;
    const arc = reduced ? 0 : Math.sin(t * Math.PI);
    pawn.current.position.set(
      MathUtils.lerp(fromX,to[0],t),
      .055 + arc * HOP_HEIGHT,
      MathUtils.lerp(fromZ,to[2],t),
    );
    pawn.current.rotation.y = Math.atan2(to[0]-fromX, to[2]-fromZ);
    const stretch = reduced ? 1 : .82 + arc * .37;
    const width = 1 / Math.sqrt(stretch);
    body.current.scale.set(width, stretch, width);
    tracking.copy(pawn.current.position);
    if (progress >= pathCoords.length) {
      complete.current = true;
      body.current.scale.setScalar(1);
      onMoveComplete();
    }
  });

  return <group ref={pawn} rotation-y={.38}>
    {emote && <Html center position={[0,1.95,0]} zIndexRange={[3,1]} style={{pointerEvents:'none'}}>
      <span className="pawn-emote">{emote}</span>
    </Html>}
    <group ref={body}>
      <mesh position-y={.08} castShadow>
        <cylinderGeometry args={[.34,.37,.16,24]} /><meshStandardMaterial color={color} />
      </mesh>
      <mesh position-y={.145}><cylinderGeometry args={[.31,.33,.045,24]} /><meshStandardMaterial color="#fff5d2" /></mesh>
      <mesh position-y={.34} castShadow><capsuleGeometry args={[.244,.13,5,12]} /><meshStandardMaterial color={color} /></mesh>
      <mesh position-y={.73} castShadow>
        {shape === 'robot' ? <boxGeometry args={[.64,.54,.57]} />
          : shape === 'capsule' ? <capsuleGeometry args={[.31,.31,6,18]} />
          : <sphereGeometry args={[.355,20,14]} />}
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0,.70,.193]} scale={[.283,.233,.19]}><sphereGeometry args={[1,18,12]} /><meshStandardMaterial color="#fff9dd" /></mesh>
      {shape === 'duck' && <mesh position={[0,.62,.39]} scale={[.17,.07,.12]}>
        <sphereGeometry args={[1,16,10]} /><meshStandardMaterial color="#ffab28" />
      </mesh>}
      {shape === 'robot' && <group position-y={1.05}>
        <mesh><cylinderGeometry args={[.025,.025,.2,8]} /><meshStandardMaterial color="#253653" /></mesh>
        <mesh position-y={.11}><sphereGeometry args={[.065,12,8]} /><meshStandardMaterial color="#ffcf26" /></mesh>
      </group>}
      {[-1,1].map((side) => <group key={side}>
        {shape !== 'robot' && shape !== 'capsule' && shape !== 'duck' &&
          <mesh position={[side*.235,.981,0]} castShadow><sphereGeometry args={[.126,12,8]} /><meshStandardMaterial color={color} /></mesh>}
        <mesh position={[side*.099,.732,.366]} scale={[.039,.066,.034]}><sphereGeometry args={[1,10,8]} /><meshBasicMaterial color="#182845" /></mesh>
        <mesh position={[side*.174,.665,.335]} scale={[.047,.024,.014]}><sphereGeometry args={[1,10,8]} /><meshBasicMaterial color="#ff977e" /></mesh>
      </group>)}
      {active && <mesh position-y={1.51} rotation-x={Math.PI}>
        <coneGeometry args={[.19,.29,4]} /><meshStandardMaterial color="#ffbe00" emissive="#ff8c00" emissiveIntensity={.45} />
      </mesh>}
    </group>
  </group>;
}
