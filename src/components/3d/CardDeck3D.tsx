import { useEffect, useMemo, useRef } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Group, MathUtils, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import type { EventCard } from '../../types/game';

interface DeckProps {
  card: EventCard | null;
  onDraw: () => void;
  classic?: boolean;
  speed?: number;
  onReveal: () => void;
}

function cardTexture(card: EventCard | null) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 800;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const main = card && card.steps < 0 ? '#d34059' : '#5231ba';
  ctx.fillStyle = card ? '#fff8de' : main;
  ctx.beginPath();
  ctx.roundRect(0,0,600,800,46);
  ctx.fill();
  ctx.strokeStyle = card ? main : '#ffc642';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(22,22,556,756,34);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (card) {
    ctx.fillStyle = main;
    ctx.font = '700 67px Kanit';
    ctx.fillText(card.title,300,111,500);
    ctx.font = '1000 216px Nunito';
    ctx.fillText(card.steps > 0 ? '+' + card.steps : String(card.steps),300,card.imageUrl ? 487 : 360,470);
    ctx.font = '600 47px Kanit';
    ctx.fillText(card.steps > 0 ? 'เดินหน้า' : 'ถอยหลัง',300,card.imageUrl ? 616 : 530);
    ctx.font = '500 39px Kanit';
    ctx.fillStyle = '#152e58';
    ctx.fillText(card.description,300,card.moneyDelta ? 671 : 692,500);
    if (card.moneyDelta) {
      ctx.fillStyle = main;
      ctx.fillText(`เงิน ${card.moneyDelta > 0 ? '+' : ''}${card.moneyDelta.toLocaleString('en-US')}`,300,732,500);
    }
  } else {
    ctx.fillStyle = '#7954df';
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.translate(300,400);
      ctx.rotate(i * Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.lineTo(-31,-245);
      ctx.lineTo(31,-245);
      ctx.fill();
      ctx.restore();
    }
    ctx.font = '1000 550px Nunito';
    ctx.fillStyle = '#331676';
    ctx.fillText('?',300,452);
    ctx.fillStyle = '#ffd443';
    ctx.fillText('?',300,425);
    ctx.fillStyle = '#ffefab';
    for (const x of [85,515]) for (const y of [96,704]) {
      ctx.beginPath();
      ctx.moveTo(x,y-39);
      ctx.lineTo(x+28,y);
      ctx.lineTo(x,y+39);
      ctx.lineTo(x-28,y);
      ctx.fill();
    }
  }
  return texture;
}

function Print({ card }: { card: EventCard | null }) {
  const texture = useMemo(() => cardTexture(card), [card]);
  useEffect(() => {
    const image = new Image();
    if (card?.imageUrl) {
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        const canvas = texture.image as HTMLCanvasElement;
        const scale = Math.min(430 / image.width, 195 / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        canvas.getContext('2d')!.drawImage(image,300-width/2,265-height/2,width,height);
        texture.needsUpdate = true;
      };
      image.onerror = () => {
        const context = (texture.image as HTMLCanvasElement).getContext('2d')!;
        context.fillText('โหลดรูปไม่ได้',300,265);
        texture.needsUpdate = true;
      };
      image.src = card.imageUrl;
    }
    return () => {
      image.onload = null;
      image.onerror = null;
      texture.dispose();
    };
  }, [card, texture]);
  return <mesh position-z={.036}>
    <planeGeometry args={[1.83,2.44]} />
    <meshBasicMaterial map={texture} transparent toneMapped={false} />
  </mesh>;
}

function Reveal({ card, onReveal, classic, speed = 1 }: { classic: boolean; card: EventCard; speed?: number; onReveal: () => void }) {
  const group = useRef<Group>(null!);
  const time = useRef(0);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = useMemo(() => new Quaternion().setFromAxisAngle(new Vector3(1,0,0), -Math.PI/2), []);
  const flip = useMemo(() => new Quaternion(), []);
  const axis = useMemo(() => new Vector3(0,1,0), []);
  useFrame(({ camera, size }, delta) => {
    if (time.current >= 2.25) return;
    time.current += Math.min(.1, delta) * speed;
    const rise = MathUtils.smoothstep(time.current,0,.57);
    const fall = MathUtils.smoothstep(time.current,1.96,2.25);
    const t = reduced ? 1 : rise - fall;
    const mesh = group.current;
    // ยกจากตำแหน่งกองไพ่เข้ากลางภาพ แม้ผู้เล่นหมุนกล้องไว้
    const offset = classic ? -1.45 : 0;
    mesh.position.set(offset,.59,offset).lerp(camera.position,t);
    mesh.position.addScaledVector(camera.position,-.56*t);
    mesh.quaternion.copy(start).slerp(camera.quaternion,t);
    mesh.quaternion.multiply(flip.setFromAxisAngle(axis,Math.PI*(1-t)));
    const zoom = Math.min(size.width / 2.7, size.height / 4.9) / camera.zoom;
    mesh.scale.setScalar(MathUtils.lerp(1,zoom,t));
    if (time.current >= 2.25) onReveal();
  });
  return <group ref={group}>
    <RoundedBox args={[1.91,2.52,.064]} radius={.03} smoothness={2}>
      <meshStandardMaterial color="#fff4cf" />
    </RoundedBox>
    <Print card={card} />
    <group rotation-y={Math.PI}><Print card={null} /></group>
  </group>;
}

export function CardDeck3D({ classic, card, speed = 1, onDraw, onReveal }: DeckProps) {
  return <>
    <group rotation-y={classic?Math.PI/4:0} position={classic?[-1.45,0,-1.45]:[0,0,0]}>
    <group rotation-x={-Math.PI/2} position-y={.03} onClick={(event) => {
      event.stopPropagation();
      if (event.delta < 5) onDraw();
    }}>
      {Array.from({ length: 6 }, (_, index) => <RoundedBox key={index} args={[1.92,2.53,.086]}
        radius={.04} smoothness={2} castShadow position-z={.045+index*.078} rotation-z={index%2 ? 0 : -.055}>
        <meshStandardMaterial color={index%2 ? '#fff4d5' : '#6b3bd7'} />
      </RoundedBox>)}
      <group position-z={.45}><Print card={null} /></group>
    </group>
    </group>
    {card && <Reveal classic={!!classic} card={card} speed={speed} onReveal={onReveal} />}
  </>;
}
