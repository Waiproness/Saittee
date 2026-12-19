import { Suspense, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { BoardTile } from '../3d/BoardTile';
import { getBoardLayout } from '../../utils/boardLayout';
import { readLibrary, storeLibrary } from '../../utils/customLibrary';
import { getRent } from '../../utils/economy';
import { makeClassicBoard, importClassicBoard, themes, zones } from '../../utils/editorData';
import type { BoardTemplate } from '../../types/game';
import { CloudSave, LibraryPicker, EditorActions, Field, ImagePreview, useEditorActions } from './EditorControls';

const layout = getBoardLayout();
const specialNames = {
  START: 'START',
  ISLAND: 'JAIL',
  FESTIVAL: 'FESTIVAL X2',
  WARP: 'WARP',
  CHANCE: 'CHANCE ?',
  MINIGAME: 'MINIGAME',
  EVENT: 'EVENT',
};
const palette = {
  green: '#44B878',
  teal: '#18BFC4',
  blue: '#439FE0',
  purple: '#8954DE',
  pink: '#E95AA9',
  yellow: '#F4CE33',
  orange: '#F29B42',
  red: '#E16160',
};

function PreviewCamera() {
  const zoom = useThree(({ size }) => Math.min(size.width / 26.8, size.height / 19));
  return (
    <OrbitControls
      makeDefault
      enablePan={false}
      minZoom={zoom * 0.9}
      maxZoom={zoom * 2.5}
      maxPolarAngle={1.35}
      ref={(controls) => {
        if (!controls) return;
        controls.object.zoom = zoom;
        controls.object.updateProjectionMatrix();
      }}
    />
  );
}

export function BoardEditor({ active }: { active: boolean }) {
  const [saved] = useState(() => readLibrary('board')[0]);
  const [id, setId] = useState(() => saved?.id ?? crypto.randomUUID());
  const [board, setBoard] = useState(() => saved?.data ?? makeClassicBoard('campus'));
  const [theme, setTheme] = useState(board.theme);
  const [index, setIndex] = useState(0);
  const selected = board.tiles[index]!;
  const actions = useEditorActions(board, importClassicBoard, (value) =>
    storeLibrary('board', { id, name: value.name, data: value }),
  );
  function replace(value: BoardTemplate) {
    setBoard(value);
    setTheme(value.theme);
    setIndex(0);
  }
  function update(tile: BoardTemplate['tiles'][number]) {
    setBoard((value) => ({ ...value, tiles: value.tiles.map((item) => (item.index === index ? tile : item)) }));
  }
  return (
    <>
      <div className="studio-toolbar flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2>กระดานของฉัน</h2>
          <div className="flex flex-wrap items-end gap-2">
            <Field name="ธีมกระดาน">
              <select
                value={theme}
                onChange={(e) => {
                  const choice = themes.find((item) => item === e.target.value);
                  if (choice) setTheme(choice);
                }}
              >
                {themes.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <button type="button" onClick={() => replace({ ...makeClassicBoard(theme), name: board.name })}>
              สุ่มกระดานใหม่
            </button>
          </div>
        </div>
        <EditorActions
          message={actions.message}
          onSave={actions.save}
          onExport={() => actions.download('campus-board.json')}
          onImport={(file) =>
            void actions.importFile(file, (value) => {
              setId(crypto.randomUUID());
              replace(value);
            })
          }
        />
      </div>
      <div className="flex flex-wrap gap-4 mb-4">
        <CloudSave kind="board" read={() => importClassicBoard(board)} />
        <LibraryPicker
          kind="board"
          id={id}
          onNew={() => {
            setId(crypto.randomUUID());
            replace(makeClassicBoard(theme));
          }}
          onSelect={(key) => {
            const item = readLibrary('board').find((entry) => entry.id === key);
            if (item) {
              setId(key);
              replace(item.data);
            }
          }}
        />
        <Field name="ชื่อกระดาน">
          <input value={board.name} onChange={(e) => setBoard({ ...board, name: e.target.value })} />
        </Field>
      </div>
      <div className="studio-split">
        <div className="studio-preview" aria-label="ตัวอย่างกระดาน 3 มิติ">
          {active && (
            <Canvas orthographic camera={{ position: [19, 23, 19], near: 0.1, far: 100 }} dpr={[1, 1.5]}>
              <ambientLight intensity={1.7} />
              <directionalLight position={[-6, 10, 4]} intensity={2} />
              <mesh position-y={-0.32}>
                <boxGeometry args={[18.4, 0.55, 18.4]} />
                <meshStandardMaterial color="#267982" />
              </mesh>
              <mesh position-y={-0.12}>
                <boxGeometry args={[14.3, 0.2, 14.3]} />
                <meshStandardMaterial color="#95d05d" />
              </mesh>
              <Suspense fallback={null}>
                {board.tiles.map((tile) => (
                  <BoardTile
                    key={tile.index}
                    tile={tile.kind === 'PROPERTY' ? { ...tile, ownerId: null, level: 0 } : tile}
                    position={layout[tile.index]!.position}
                    selected={index === tile.index}
                    onClick={(item) => setIndex(item.index)}
                  />
                ))}
              </Suspense>
              <PreviewCamera />
            </Canvas>
          )}
        </div>
        <div className="studio-pane grid content-start gap-4">
          <Field name="เลือกช่อง">
            <select size={4} value={index} onChange={(e) => setIndex(Number(e.target.value))}>
              {board.tiles.map((tile) => (
                <option key={tile.index} value={tile.index}>
                  {tile.index} · {tile.name}
                </option>
              ))}
            </select>
          </Field>
          {selected.kind !== 'PROPERTY' && (
            <p className="studio-status">ช่อง {specialNames[selected.kind]} ล็อกประเภท</p>
          )}
          <Field name="ชื่อสถานที่">
            <input
              value={selected.name}
              required
              onChange={(e) => update({ ...selected, name: e.target.value })}
            />
          </Field>
          <Field name="รายละเอียดสถานที่ (ไม่บังคับ)">
            <textarea
              rows={3}
              maxLength={280}
              placeholder="อธิบายจุดเด่น เรื่องราว หรือข้อมูลของสถานที่นี้..."
              value={selected.description ?? ''}
              onChange={(e) => {
                const value = e.target.value;
                if (value) update({ ...selected, description: value });
                else {
                  const { description: _desc, ...rest } = selected;
                  update(rest);
                }
              }}
            />
          </Field>
          {selected.kind === 'PROPERTY' && (
            <>
              <Field name="โซน">
                <select
                  value={selected.zone}
                  onChange={(e) => {
                    const zone = zones.find((item) => item === e.target.value);
                    if (zone) update({ ...selected, zone, color: palette[zone] });
                  }}
                >
                  {zones.map((zone) => (
                    <option key={zone}>{zone}</option>
                  ))}
                </select>
              </Field>
              <Field name="สีโซน">
                <input
                  type="color"
                  value={selected.color}
                  onChange={(e) => update({ ...selected, color: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field name="ราคาซื้อ">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={Number.isNaN(selected.price) ? '' : selected.price}
                    onChange={(e) => update({ ...selected, price: e.target.valueAsNumber })}
                  />
                </Field>
                <Field name="ค่าผ่านทาง Lv.0">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder={String(getRent({ ...selected, ownerId: 'preview', level: 0 }))}
                    value={selected.rent ?? ''}
                    onChange={(e) => {
                      if (e.target.value !== '') update({ ...selected, rent: e.target.valueAsNumber });
                      else {
                        const { rent: _rent, ...tile } = selected;
                        update(tile);
                      }
                    }}
                  />
                </Field>
              </div>
            </>
          )}
          <Field name="ลิงก์รูปสถานที่ (ไม่บังคับ)">
            <input
              inputMode="url"
              value={selected.imageUrl ?? ''}
              onChange={(e) => update({ ...selected, imageUrl: e.target.value })}
            />
          </Field>
          <ImagePreview
            key={index}
            url={selected.imageUrl}
            alt="ตัวอย่างรูปสถานที่"
            onUpload={(imageUrl) =>
              setBoard((value) => ({
                ...value,
                tiles: value.tiles.map((tile) => (tile.index === index ? { ...tile, imageUrl } : tile)),
              }))
            }
          />
        </div>
      </div>
    </>
  );
}
