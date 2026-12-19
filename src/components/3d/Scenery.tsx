import { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Point = [number, number, number];

// รวมชิ้นส่วนฉากนิ่งเป็นเมชเดียว ลดจำนวนครั้งที่ส่งงานให้ GPU
function makePark(classic: boolean) {
  const parts: BufferGeometry[] = [];
  function add(shape: BufferGeometry, color: string, point: Point) {
    const mesh = shape.index ? shape.toNonIndexed() : shape;
    mesh.translate(...point);
    const rgb = new Color(color);
    const colors = new Float32Array(mesh.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    mesh.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(mesh);
  }
  function tree(x: number, z: number, height: number, pine = false) {
    add(new CylinderGeometry(0.07, 0.1, 0.7, 7), '#a86338', [x, 0.27, z]);
    if (pine) {
      add(new ConeGeometry(0.4, height * 0.72, 8), '#14935c', [x, height * 0.52, z]);
      add(new ConeGeometry(0.31, height * 0.64, 8), '#43bf59', [x, height * 0.8, z]);
    } else {
      add(new DodecahedronGeometry(0.45).scale(1, height, 1), '#55b62d', [x, height * 0.58, z]);
      add(new DodecahedronGeometry(0.35).scale(1, height, 1), '#8ad833', [x + 0.08, height * 0.75, z]);
    }
  }
  if (!classic) {
    for (const side of [-1, 1]) {
      add(new BoxGeometry(2.9, 0.025, 0.59), '#ffe3a4', [side * 2.48, 0.01, 0]);
      add(new BoxGeometry(0.62, 0.025, 2.9), '#ffe3a4', [0, 0.01, side * 2.47]);
      for (const edge of [-1, 1]) {
        tree(3.28 * side, 3.22 * edge, 1.45, side === edge);
        tree(2.48 * side, 3.38 * edge, 0.98, side !== edge);
        tree(3.49 * side, 2.39 * edge, 0.95);
        for (let i = 0; i < 5; i++) {
          add(new DodecahedronGeometry(0.24 + (i % 2) * 0.08), i % 2 ? '#66c834' : '#2fba62', [
            (2.84 + 0.24 * i) * side,
            0.12,
            (2.57 - 0.2 * i) * edge,
          ]);
        }
        for (let i = 0; i < 12; i++) {
          const x = (0.6 + ((i * 17) % 29) / 10) * side;
          const z = (0.55 + ((i * 13) % 31) / 10) * edge;
          add(new DodecahedronGeometry(0.065), ['#ffea67', '#fff7cf', '#ff8982'][i % 3]!, [x, 0.05, z]);
        }
      }
    }
    // สระน้ำและศิลาขอบทาง
    for (const [x, z, radius] of [
      [-2.36, 1.65, 0.91],
      [-1.75, 2.08, 0.64],
    ] as const) {
      add(new CylinderGeometry(radius + 0.12, radius + 0.12, 0.05, 16).scale(1, 1, 0.76), '#f9de97', [x, 0.02, z]);
      add(new CylinderGeometry(radius, radius, 0.06, 16).scale(1, 1, 0.76), '#39c9ee', [x, 0.05, z]);
    }
    for (let i = 0; i < 3; i++) {
      add(new BoxGeometry(0.34, 0.02, 0.044), '#d4ffff', [-2.56 + i * 0.28, 0.09, 1.46 + i * 0.25]);
    }
    // หอนาฬิกาประจำวิทยาเขต
    const x = -1.76,
      z = -2.17;
    add(new BoxGeometry(1.06, 1.55, 1.04), '#ffe1a5', [x, 0.8, z]);
    for (const side of [-1, 1]) {
      add(new BoxGeometry(0.68, 0.72, 0.87), '#fff4cd', [x + 0.81 * side, 0.37, z]);
      add(new ConeGeometry(0.65, 0.45, 4).rotateY(Math.PI / 4), '#ed684c', [x + 0.81 * side, 0.94, z]);
      add(new BoxGeometry(0.26, 0.39, 0.04), '#346589', [x + 0.84 * side, 0.39, z + 0.44]);
    }
    add(new BoxGeometry(0.38, 0.59, 0.09), '#75474e', [x, 0.32, z + 0.51]);
    add(new BoxGeometry(1.18, 0.11, 1.18), '#fff5db', [x, 1.51, z]);
    add(new ConeGeometry(0.92, 0.78, 4).rotateY(Math.PI / 4), '#f65343', [x, 1.94, z]);
    add(new CylinderGeometry(0.26, 0.26, 0.09, 24).rotateX(Math.PI / 2), '#fffce5', [x, 1.08, z + 0.55]);
    add(new TorusGeometry(0.25, 0.035, 6, 24), '#75474e', [x, 1.08, z + 0.6]);
    add(new BoxGeometry(0.03, 0.17, 0.03), '#344165', [x, 1.15, z + 0.62]);
    add(new BoxGeometry(0.12, 0.03, 0.03), '#344165', [x + 0.05, 1.08, z + 0.62]);
    add(new CylinderGeometry(0.026, 0.026, 0.55, 6), '#704534', [x, 2.47, z]);
    add(new BoxGeometry(0.42, 0.23, 0.045), '#ffda38', [x + 0.21, 2.65, z]);
    // ม้านั่งและแนวรั้ว
    for (const [bx, bz] of [
      [1.93, 2.24],
      [2.3, -1.67],
    ] as const) {
      for (const sign of [-1, 1]) add(new BoxGeometry(0.1, 0.35, 0.36), '#865134', [bx + sign * 0.42, 0.16, bz]);
      add(new BoxGeometry(1.2, 0.1, 0.4), '#ec9753', [bx, 0.36, bz]);
      add(new BoxGeometry(1.2, 0.22, 0.09), '#ef8a3a', [bx, 0.57, bz - 0.18]);
    }
    for (const side of [1, -1]) {
      for (let i = 0; i < 6; i++)
        add(new BoxGeometry(0.1, 0.37, 0.1), '#fff2ce', [side * (0.78 + 0.29 * i), 0.17, side * 3.55]);
      add(new BoxGeometry(1.63, 0.09, 0.07), '#ffe8ba', [side * 1.51, 0.22, side * 3.55]);
    }
  } else {
    // สนามรอบฐานกระดาน ใช้ตำแหน่งคงที่เพื่อไม่ให้ฉากเปลี่ยนทุกเทิร์น
    for (let i = 1; i <= 1250; i++) {
      const x = ((i * 17.873) % 56) - 28;
      const z = ((i * i * 1.723) % 56) - 28;
      const edge = Math.max(Math.abs(x), Math.abs(z));
      if (edge < 9.6 || (edge < 11.3 && Math.min(Math.abs(x), Math.abs(z)) < 5.2)) continue;
      if (i % 9 === 0) {
        const size = 0.4 + (i % 7) * 0.1;
        add(new DodecahedronGeometry(size), i % 2 ? '#419e56' : '#6fc344', [x, -1, z]);
        add(new DodecahedronGeometry(size * 0.7), '#92d446', [x + 0.48, -0.89, z + 0.3]);
      } else {
        add(new ConeGeometry(0.09, 0.35, 4).rotateZ(0.4), '#58ab44', [x, -1.03, z]);
        add(new ConeGeometry(0.075, 0.25, 4).rotateZ(-0.5), '#a5dc54', [x + 0.1, -1.04, z]);
        if (i % 4 === 0) add(new DodecahedronGeometry(0.105), i % 8 ? '#fffacc' : '#ffd94d', [x, -0.84, z]);
      }
    }
  }
  return mergeGeometries(parts);
}

export function Scenery({ classic = false }: { classic?: boolean }) {
  const park = useMemo(() => makePark(false), []);
  if (classic) return <Meadow park={park} />;
  return (
    <group>
      <RoundedBox args={[12.4, 0.7, 12.4]} position={[0, -0.73, 0]} radius={0.32} smoothness={3} castShadow>
        <meshStandardMaterial color="#287ba0" />
      </RoundedBox>
      <RoundedBox args={[12.36, 0.25, 12.36]} position={[0, -0.48, 0]} radius={0.12} smoothness={2}>
        <meshStandardMaterial color="#4cd4cc" />
      </RoundedBox>
      <RoundedBox args={[12.2, 0.24, 12.2]} position={[0, -0.32, 0]} radius={0.11} smoothness={2} receiveShadow>
        <meshStandardMaterial color="#1b726e" />
      </RoundedBox>
      <RoundedBox args={[8.1, 0.4, 8.1]} position={[0, -0.22, 0]} radius={0.16} smoothness={2} receiveShadow>
        <meshStandardMaterial color="#93dd51" />
      </RoundedBox>
      <mesh geometry={park} position={[0, -0.02, 0]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
    </group>
  );
}

function Meadow({ park }: { park: BufferGeometry }) {
  const grass = useMemo(() => makePark(true), []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-1.12} receiveShadow>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#69b763" />
      </mesh>
      <mesh geometry={grass} castShadow receiveShadow>
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
      <RoundedBox args={[18.6, 0.86, 18.6]} radius={0.33} position-y={-0.68} castShadow>
        <meshStandardMaterial color="#185f62" />
      </RoundedBox>
      <RoundedBox args={[18.45, 0.24, 18.45]} radius={0.11} position-y={-0.37}>
        <meshStandardMaterial color="#49c1a0" />
      </RoundedBox>
      <RoundedBox args={[14, 0.35, 14]} radius={0.14} position-y={-0.2} receiveShadow>
        <meshStandardMaterial color="#99d65c" />
      </RoundedBox>
      <mesh
        geometry={park}
        rotation-y={Math.PI / 2}
        scale={[1.7, 1.25, 1.7]}
        position-y={-0.01}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial vertexColors flatShading />
      </mesh>
    </group>
  );
}

export function CashStacks({ cash, color, seat }: { cash: number; color: string; seat: number }) {
  const bundles = Math.max(0, Math.min(20, Math.ceil(cash / 1800)));
  return (
    <group rotation-y={(seat * Math.PI) / 2}>
      <group position={[3, -1.08, 10.45]}>
        {Array.from({ length: bundles }, (_, i) => (
          <group
            key={i}
            position={[((i % 3) - 1) * 1.25, Math.floor(i / 3) * 0.24, 0]}
            rotation-y={i % 2 ? 0.09 : -0.09}
          >
            <mesh castShadow position-y={0.12}>
              <boxGeometry args={[1.14, 0.23, 0.68]} />
              <meshStandardMaterial color="#288f60" />
            </mesh>
            <mesh position-y={0.22}>
              <boxGeometry args={[1.15, 0.035, 0.69]} />
              <meshStandardMaterial color="#a6f389" />
            </mesh>
            <mesh position-y={0.12}>
              <boxGeometry args={[0.29, 0.25, 0.71]} />
              <meshStandardMaterial color={color} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
