import { useEffect, useMemo } from 'react';
import { RoundedBox, Text } from '@react-three/drei';
import { animated, useSpring } from '@react-spring/three';
import { CanvasTexture, Color, SRGBColorSpace } from 'three';
import latin from '@fontsource/nunito/files/nunito-latin-900-normal.woff?url';
import type { BuildingLevel, TileData as ClassicTile } from '../../types/game';
import type { TileData as OriginalTile } from '../../types/legacy';
type TileData = ClassicTile | OriginalTile;
import type { TilePlacement } from '../../utils/boardLayout';

interface TileProps {
  tile: TileData;
  position: TilePlacement['position'];
  ownerColor?: string | undefined;
  selected: boolean;
  onClick: (tile: TileData) => void;
}

function Building({ level, color }: { level: BuildingLevel; color: string }) {
  const { growth } = useSpring({
    from: { growth: .01 }, to: { growth: 1 },
    config: { mass: .7, tension: 235, friction: 13 },
    immediate: matchMedia('(prefers-reduced-motion: reduce)').matches,
  });
  const height = level === 1 ? .48 : level === 2 ? .94 : 1.3;
  return <animated.group position={[0,0,-.5]} scale-y={growth}>
    <RoundedBox args={[.73,height,.59]} position={[0,height/2,0]} radius={.045} smoothness={1} castShadow>
      <meshStandardMaterial color="#fff4d1" />
    </RoundedBox>
    {Array.from({ length: level }, (_, i) => <group key={i} position={[0,.22+i*.38,0]}>
      {[-1,1].map((side) => <mesh key={side} position={[side*.16,0,.3]}>
        <boxGeometry args={[.15,.2,.04]} /><meshStandardMaterial color="#26689a" />
      </mesh>)}
      <mesh position={[.37,0,0]}><boxGeometry args={[.02,.17,.31]} /><meshStandardMaterial color="#4494b7" /></mesh>
    </group>)}
    <mesh position={[0,height+.14,0]} rotation-y={Math.PI/4} castShadow>
      {level === 2 ? <boxGeometry args={[.76,.25,.76]} /> : <coneGeometry args={[.68,.46,4]} />}
      <meshStandardMaterial color={color} flatShading />
    </mesh>
    {level === 3 && <mesh position={[0,height+.55,0]} castShadow>
      <octahedronGeometry args={[.24]} /><meshStandardMaterial color="#ffb600" />
    </mesh>}
  </animated.group>;
}

function Corner({ kind }: { kind: Exclude<TileData['kind'],'PROPERTY'> }) {
  if (kind === 'CHANCE' || kind === 'FESTIVAL' || kind === 'START') return <group rotation-y={Math.PI/4}>
    <Text font={latin} fontSize={kind==='CHANCE'?1.14:.63} color="white" outlineWidth={.045} outlineColor="#37236b"
      position={[0,.39,-.16]} rotation-x={-.65}>{kind==='CHANCE'?'?':kind==='START'?'GO':'X2'}</Text>
  </group>;
  if(kind==='MINIGAME') return <group rotation={[0,Math.PI/4,0]} position={[0,.3,-.22]}>
    <RoundedBox args={[1.15,.51,.58]} radius={.19} castShadow><meshStandardMaterial color="#47388c"/></RoundedBox>
    {[-1,1].map(i=><mesh key={i} position={[i*.29,.24,.08]}><sphereGeometry args={[.135]}/><meshStandardMaterial color={i>0?'#ff6372':'#ffe852'}/></mesh>)}
  </group>;
  if (kind === 'WARP') return <group position={[0,.57,-.27]}>
    <mesh castShadow><torusGeometry args={[.52,.13,8,24]} /><meshStandardMaterial color="#8132ec" /></mesh>
    <mesh><circleGeometry args={[.44,32]} /><meshBasicMaterial color="#57eeff" /></mesh>
    <mesh position-z={.01}><torusGeometry args={[.28,.04,8,24]} /><meshBasicMaterial color="white" /></mesh>
  </group>;
  if (kind === 'ISLAND') return <group position={[0,0,-.29]}>
    <mesh castShadow rotation-z={-.16} position-y={.42}><cylinderGeometry args={[.08,.14,.87,7]} /><meshStandardMaterial color="#a64e22" /></mesh>
    {Array.from({length: 6}, (_,i) => <group key={i} rotation-y={i*Math.PI/3}>
      <mesh position={[.31,.89,0]} rotation-z={-.2} scale={[.53,.13,.21]} castShadow>
        <octahedronGeometry /><meshStandardMaterial color={i%2 ? '#25ad52' : '#72d935'} />
      </mesh>
    </group>)}
  </group>;
  return <group position={[0,.35,-.21]}>
    <mesh castShadow><cylinderGeometry args={[.42,.31,.65,14]} /><meshStandardMaterial color="white" /></mesh>
    <mesh position-y={.33}><cylinderGeometry args={[.36,.36,.025,14]} /><meshStandardMaterial color="#87402a" /></mesh>
    <mesh position-x={.41}><torusGeometry args={[.19,.066,8,16]} /><meshStandardMaterial color="white" /></mesh>
  </group>;
}

function drawTileLabel(canvas: HTMLCanvasElement, text: string, color: string) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const size = Math.max(44, Math.min(72, Math.round(620 / Math.max(4, text.length))));
  ctx.font = `700 ${size}px Kanit, Nunito, sans-serif`;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 24);
}

function TileLabel({ text, color, position }: { text: string; color: string; position: [number, number, number] }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    drawTileLabel(canvas, text, color);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [text, color]);

  useEffect(() => {
    let active = true;
    void document.fonts?.ready.then(() => {
      if (!active) return;
      drawTileLabel(texture.image as HTMLCanvasElement, text, color);
      texture.needsUpdate = true;
    });
    return () => {
      active = false;
      texture.dispose();
    };
  }, [texture, text, color]);

  return (
    <mesh position={position} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.82, 0.455]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function BoardTile({ tile, position, ownerColor, selected, onClick }: TileProps) {
  const property = tile.kind === 'PROPERTY';
  const base = property ? '#fffcee' : tile.color;
  const surface = ownerColor ? new Color(base).lerp(new Color(ownerColor), .43) : base;
  return <group position={position} onClick={(event) => {
    event.stopPropagation();
    if (event.delta < 5) onClick(tile);
  }}>
    <RoundedBox args={[1.93,.38,1.93]} position-y={-.19} radius={.12} smoothness={2} receiveShadow castShadow>
      <meshStandardMaterial color={selected ? '#ffea75' : surface} />
    </RoundedBox>
    {ownerColor && <RoundedBox args={[1.97,.16,1.97]} position-y={-.2} radius={.075} smoothness={1}>
      <meshBasicMaterial color={ownerColor} />
    </RoundedBox>}
    {property && (tile.rentMultiplier ?? 1) > 1 && <group position={[0,1.05+tile.level*.46,-.48]} rotation-y={Math.PI/4}>
      <RoundedBox args={[1.05,.58,.14]} radius={.06}><meshBasicMaterial color={tile.rentMultiplier===4?'#d97706':'#c22c68'}/></RoundedBox>
      <Text font={latin} fontSize={.46} position-z={.08}>X{tile.rentMultiplier}</Text>
    </group>}
    {property && <>
      <RoundedBox args={[1.86,.07,.43]} position={[0,.01,-.68]} radius={.034} smoothness={1} receiveShadow>
        <meshStandardMaterial color={tile.color} />
      </RoundedBox>
      {tile.level > 0 && <Building key={tile.level} level={tile.level} color={ownerColor ?? tile.color} />}
      <Text font={latin} characters="0123456789," position={[0,.025,.57]} rotation-x={-Math.PI/2} fontSize={.34} color="#264562">
        {tile.price.toLocaleString('en-US')}
      </Text>
    </>}
    {!property && <Corner kind={tile.kind} />}
    <TileLabel
      text={tile.name}
      color={tile.kind === 'CHANCE' ? 'white' : '#122a50'}
      position={[0, 0.026, property ? 0.12 : 0.61]}
    />
  </group>;
}
