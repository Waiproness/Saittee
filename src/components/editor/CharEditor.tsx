import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Vector3 } from 'three';
import { PlayerPawn } from '../3d/PlayerPawn';
import type { Character } from '../../types/game';
import { parseCharacter, shapes } from '../../utils/editorData';
import { readLibrary, storeLibrary } from '../../utils/customLibrary';
import { LibraryPicker, CloudSave, EditorActions, Field, ImagePreview, useEditorActions } from './EditorControls';

const tracking = new Vector3();
function newCharacter(): Character {
  return { id: crypto.randomUUID(), name: 'ตัวหมากของฉัน', shape: 'pawn', color: '#fa5269' };
}
export function CharEditor({ active }: { active: boolean }) {
  const [character, setCharacter] = useState<Character>(
    () => readLibrary('character')[0]?.data ?? newCharacter(),
  );
  const actions = useEditorActions(character, parseCharacter, (value) =>
    storeLibrary('character', { id: value.id, name: value.name, data: value }),
  );
  return (
    <>
      <div className="studio-toolbar flex flex-wrap items-start justify-between gap-4">
        <h2>ตัวละครของฉัน</h2>
        <EditorActions message={actions.message} onSave={actions.save} />
      </div>
      <LibraryPicker
        kind="character"
        id={character.id}
        onNew={() => setCharacter(newCharacter())}
        onSelect={(id) => {
          const item = readLibrary('character').find((entry) => entry.id === id);
          if (item) setCharacter({ ...item.data, id });
        }}
      />
      <CloudSave kind="character" read={() => parseCharacter(character)} />
      <div className="studio-split">
        <div className="studio-preview" aria-label="ตัวอย่างตัวละคร 3 มิติ">
          {active && (
            <Canvas camera={{ position: [2, 1.9, 3], fov: 34 }}>
              <ambientLight intensity={1.6} />
              <directionalLight position={[2, 5, 3]} intensity={2} />
              <mesh position-y={-0.08}>
                <cylinderGeometry args={[0.8, 0.88, 0.16, 48]} />
                <meshStandardMaterial color="#ffd442" />
              </mesh>
              <PlayerPawn
                color={character.color}
                shape={character.shape}
                position={[0, 0, 0]}
                offset={[0, 0]}
                pathCoords={[]}
                tracking={tracking}
                active={false}
                onMoveComplete={() => {}}
              />
              <OrbitControls
                target={[0, 0.53, 0]}
                enablePan={false}
                autoRotate={!matchMedia('(prefers-reduced-motion: reduce)').matches}
                autoRotateSpeed={0.8}
                minDistance={2.5}
                maxDistance={6}
              />
            </Canvas>
          )}
        </div>
        <div className="studio-pane grid content-start gap-4">
          <Field name="ชื่อตัวละคร">
            <input
              required
              value={character.name}
              onChange={(e) => setCharacter({ ...character, name: e.target.value })}
            />
          </Field>
          <Field name="สีหลัก">
            <input
              type="color"
              value={character.color}
              onChange={(e) => setCharacter({ ...character, color: e.target.value })}
            />
          </Field>
          <Field name="รูปทรง">
            <select
              value={character.shape}
              onChange={(e) => {
                const shape = shapes.find((item) => item === e.target.value);
                if (shape) setCharacter({ ...character, shape });
              }}
            >
              {shapes.map((shape) => (
                <option key={shape}>{shape}</option>
              ))}
            </select>
          </Field>
          <Field name="ลิงก์รูปโปรไฟล์หรือ Badge (ไม่บังคับ)">
            <input
              inputMode="url"
              value={character.badgeUrl ?? ''}
              onChange={(e) => setCharacter({ ...character, badgeUrl: e.target.value })}
            />
          </Field>
          <ImagePreview
            url={character.badgeUrl}
            alt="ตัวอย่าง Badge"
            onUpload={(badgeUrl) => setCharacter((value) => ({ ...value, badgeUrl }))}
          />
        </div>
      </div>
    </>
  );
}
