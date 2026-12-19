import { useState } from 'react';
import type { EventCard } from '../../types/game';
import { sampleCards } from '../../utils/sandbox';
import { MIN_DECK_SIZE, validateDeck } from '../../utils/deckEngine';
import { isCardSteps } from '../../utils/movement';
import { parseDeck } from '../../utils/editorData';
import { readLibrary, storeLibrary } from '../../utils/customLibrary';
import { LibraryPicker, CloudSave, EditorActions, Field, ImagePreview, useEditorActions } from './EditorControls';

export function DeckEditor() {
  const [saved] = useState(() => readLibrary('deck')[0]);
  const [deckId, setDeckId] = useState(() => saved?.id ?? crypto.randomUUID());
  const [name, setName] = useState(saved?.name ?? 'สำรับของฉัน');
  const [cards, setCards] = useState(saved?.data ?? sampleCards);
  const [id, setId] = useState(cards[0]?.id);
  const selected = cards.find((card) => card.id === id);
  const backward = cards.filter((card) => card.steps < 0).length;
  const errors = validateDeck(cards);
  const actions = useEditorActions(cards, parseDeck, (deck) =>
    storeLibrary('deck', { id: deckId, name, data: deck }),
  );
  const update = (patch: Partial<EventCard>) =>
    setCards((items) => items.map((card) => (card.id === id ? { ...card, ...patch } : card)));
  function add() {
    const card: EventCard = { id: crypto.randomUUID(), title: '', description: '', steps: 2 };
    setCards([...cards, card]);
    setId(card.id);
  }
  return (
    <>
      <div className="studio-toolbar flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2>สำรับเหตุการณ์</h2>
          <p>
            เดินหน้า {cards.length - backward} · ถอยหลัง {backward} · รวม {cards.length}/{MIN_DECK_SIZE}+ ใบ
          </p>
        </div>
        <EditorActions
          message={actions.message}
          onSave={actions.save}
          disabled={errors.length > 0}
          onExport={() => actions.download('campus-deck.json')}
          onImport={(file) =>
            void actions.importFile(file, (deck) => {
              setDeckId(crypto.randomUUID());
              setCards(deck);
              setId(deck[0]?.id);
            })
          }
        />
      </div>
      <div className="flex flex-wrap gap-4 mb-4">
        <LibraryPicker
          kind="deck"
          id={deckId}
          onNew={() => {
            setDeckId(crypto.randomUUID());
            setName('สำรับใหม่');
            setCards([]);
            setId(undefined);
          }}
          onSelect={(key) => {
            const item = readLibrary('deck').find((entry) => entry.id === key);
            if (item) {
              setDeckId(key);
              setName(item.name);
              setCards(item.data);
              setId(item.data[0]?.id);
            }
          }}
        />
        <Field name="ชื่อสำรับ">
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </div>
      {backward > cards.length * 0.3 && (
        <p className="studio-warning" role="status">
          การ์ดถอยหลัง {backward} จาก {cards.length} ใบ เกิน 30% ของสำรับ
        </p>
      )}
      {errors[0] && <p className="studio-status">{errors[0]}</p>}
      <CloudSave kind="deck" read={() => parseDeck(cards)} />
      <div className="studio-split studio-deck">
        <div className="studio-pane grid content-start gap-3">
          <button type="button" onClick={add}>
            + เพิ่มการ์ด
          </button>
          <div className="studio-list" aria-label="รายการการ์ด">
            {cards.map((card) => (
              <button type="button" key={card.id} aria-pressed={card.id === id} onClick={() => setId(card.id)}>
                <span>{card.title || 'การ์ดใหม่'}</span>
                <strong>
                  {card.steps > 0 ? '+' : ''}
                  {card.steps}
                </strong>
              </button>
            ))}
          </div>
        </div>
        <div className="studio-pane grid content-start gap-4">
          {selected ? (
            <>
              <Field name="ชื่อการ์ด">
                <input required value={selected.title} onChange={(e) => update({ title: e.target.value })} />
              </Field>
              <Field name="คำอธิบาย">
                <textarea
                  required
                  value={selected.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field name="ทิศทาง">
                  <select
                    value={selected.steps > 0 ? 'forward' : 'backward'}
                    onChange={(e) => update({ steps: e.target.value === 'forward' ? 2 : -1 })}
                  >
                    <option value="forward">เดินหน้า</option>
                    <option value="backward">ถอยหลัง</option>
                  </select>
                </Field>
                <Field name="จำนวนก้าว">
                  <select
                    value={selected.steps}
                    onChange={(e) => {
                      const steps = Number(e.target.value);
                      if (isCardSteps(steps)) update({ steps });
                    }}
                  >
                    {Array.from({ length: selected.steps > 0 ? 11 : 6 }, (_, index) => {
                      const steps = selected.steps > 0 ? index + 2 : -index - 1;
                      return (
                        <option key={steps} value={steps}>
                          {steps > 0 ? '+' : ''}
                          {steps}
                        </option>
                      );
                    })}
                  </select>
                </Field>
              </div>
              <Field name="เงินเพิ่มหรือลด (ไม่บังคับ)">
                <input
                  type="number"
                  step="1"
                  placeholder="เช่น -300 หรือ 500"
                  value={selected.moneyDelta ?? ''}
                  onChange={(e) => {
                    if (e.target.value !== '') update({ moneyDelta: e.target.valueAsNumber });
                    else
                      setCards((items) =>
                        items.map((card) => {
                          if (card.id !== id) return card;
                          const { moneyDelta: _moneyDelta, ...rest } = card;
                          return rest;
                        }),
                      );
                  }}
                />
              </Field>
              <Field name="ลิงก์รูปการ์ด (ไม่บังคับ)">
                <input
                  inputMode="url"
                  value={selected.imageUrl ?? ''}
                  onChange={(e) => update({ imageUrl: e.target.value })}
                />
              </Field>
              <ImagePreview
                key={id}
                url={selected.imageUrl}
                alt="ตัวอย่างรูปการ์ด"
                onUpload={(imageUrl) => update({ imageUrl })}
              />
              <button
                type="button"
                className="justify-self-start"
                onClick={() => {
                  const remaining = cards.filter((card) => card.id !== id);
                  setCards(remaining);
                  setId(remaining[0]?.id);
                }}
              >
                ลบการ์ดใบนี้
              </button>
            </>
          ) : (
            <p>เพิ่มการ์ดหรือเลือกการ์ดจากรายการ</p>
          )}
        </div>
      </div>
    </>
  );
}
