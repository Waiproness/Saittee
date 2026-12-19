import { parseClassicBoard, parseCharacter, parseDeck, record } from '../../src/utils/editorData';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function checked<T>(fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    throw new ApiError(error instanceof Error ? error.message : 'ข้อมูลไม่ถูกต้อง');
  }
}
export function label(v: unknown, max = 48) {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max) throw new ApiError('ชื่อไม่ถูกต้อง');
  return v.trim();
}
const tables = { boards: 'boards', characters: 'characters', decks: 'event_decks' } as const;
type Kind = keyof typeof tables;
type Body = Record<string, unknown>;
export function deckInput(value: unknown) {
  return parseDeck(
    Array.isArray(value)
      ? value.map((item) => {
          const card = record(item);
          return {
            ...card,
            id: card.id ?? crypto.randomUUID(),
            moneyDelta: card.moneyDelta ?? card.money_delta ?? 0,
            imageUrl: card.imageUrl ?? card.image_url ?? '',
          };
        })
      : value,
  );
}
export function boardInput(value: unknown, name: string) {
  const source = Array.isArray(value) ? { tiles: value } : record(value);
  const raw = source.tiles ?? source.tiles_json;
  return parseClassicBoard({
    name,
    theme: source.theme ?? 'campus',
    tiles: typeof raw === 'string' ? JSON.parse(raw) : raw,
  });
}
interface Row {
  id: string;
  name: string;
  owner_id: string;
  data: string;
  is_public: number;
}
export async function readItems(db: D1Database, kind: Kind, uid: string, id?: string, includePublic = false) {
  const data =
    kind === 'characters'
      ? "json_object('id',id,'name',name,'color',primary_color,'shape',model_type,'badgeUrl',coalesce(badge_image_url,''))"
      : kind === 'boards'
        ? "json_object('id',id,'theme',theme,'name',name,'tiles',json(tiles_json))"
        : `(SELECT json_group_array(json_object('id',c.id,'title',c.title,'description',c.description,'steps',c.steps,
       'moneyDelta',c.money_delta,'imageUrl',coalesce(c.image_url,''))) FROM event_cards c WHERE c.deck_id=t.id)`;
  const shared = kind !== 'characters' && (id || includePublic);
  const { results } = await db
    .prepare(
      `SELECT id,name,owner_id,${kind === 'characters' ? '0 AS is_public' : 'is_public'},
    ${data} AS data FROM ${tables[kind]} t WHERE (owner_id=?1 ${shared ? 'OR is_public=1' : ''})
    AND (?2 IS NULL OR id=?2) ORDER BY created_at DESC`,
    )
    .bind(uid, id ?? null)
    .all<Row>();
  return results.map((row) => ({ ...row, data: JSON.parse(row.data) as unknown }));
}

export async function library(
  db: D1Database,
  uid: string,
  kind: Kind,
  method: string,
  body: Body,
  id?: string,
  includePublic = false,
) {
  const table = tables[kind];
  if (method === 'GET') {
    const items = await readItems(db, kind, uid, id, includePublic);
    if (id && !items.length) throw new ApiError('ไม่พบรายการ', 404);
    return Response.json(id ? items[0] : items);
  }
  if (method === 'DELETE' && id) {
    const result = await db.prepare(`DELETE FROM ${table} WHERE owner_id=? AND id=?`).bind(uid, id).run();
    if (!result.meta.changes) throw new ApiError('ไม่พบรายการ', 404);
    return Response.json({ deleted: true });
  }
  if (method !== 'POST' && method !== 'PUT') throw new ApiError('คำสั่งไม่ถูกต้อง', 405);
  const name = label(body.name);
  const existing = await db
    .prepare(
      `SELECT id,${kind === 'characters' ? '0 AS is_public' : 'is_public'} FROM ${table} WHERE owner_id=? AND ${id ? 'id' : 'name'}=?`,
    )
    .bind(uid, id ?? name)
    .first<{ id: string; is_public: number }>();
  if ((method === 'PUT' || id) && (!existing || !id)) throw new ApiError('ไม่พบรายการ', 404);
  if (existing && method === 'POST' && body.overwrite !== true) throw new ApiError('ชื่อซ้ำ', 409);
  const key = existing?.id ?? crypto.randomUUID();
  const shared =
    body.is_public === undefined
      ? (existing?.is_public ?? 1)
      : Number(body.is_public === true || body.is_public === 1);
  const raw = body.data ?? body;
  const statements: D1PreparedStatement[] = [];
  const write = (fields: string[], values: (string | number | null)[]) => {
    statements.push(
      existing
        ? db
            .prepare(`UPDATE ${table} SET ${fields.map((f) => f + '=?').join(',')} WHERE id=? AND owner_id=?`)
            .bind(...values, key, uid)
        : db
            .prepare(
              `INSERT INTO ${table}(id,owner_id,${fields.join(',')}) VALUES(?,?,${fields.map(() => '?').join(',')})`,
            )
            .bind(key, uid, ...values),
    );
  };
  if (kind === 'characters') {
    const c = checked(() => {
      const item = record(raw);
      return parseCharacter({
        id: key,
        name,
        shape: item.shape ?? item.model_type,
        color: item.color ?? item.primary_color,
        badgeUrl: item.badgeUrl ?? item.badge_image_url ?? '',
      });
    });
    write(
      ['name', 'model_type', 'primary_color', 'badge_image_url'],
      [name, c.shape, c.color, c.badgeUrl ?? null],
    );
  } else if (kind === 'boards') {
    const board = checked(() => boardInput(raw, name));
    write(
      ['name', 'theme', 'tiles_json', 'is_public'],
      [name, board.theme, JSON.stringify(board.tiles), shared],
    );
  } else {
    const cards = checked(() => deckInput(body.cards ?? raw));
    write(['name', 'is_public'], [name, shared]);
    // D1 batch แทนที่ไพ่ทั้งสำรับในธุรกรรมเดียว
    statements.push(
      db
        .prepare(
          'DELETE FROM event_cards WHERE deck_id=? AND EXISTS(SELECT 1 FROM event_decks WHERE id=? AND owner_id=?)',
        )
        .bind(key, key, uid),
    );
    statements.push(
      db
        .prepare(
          `INSERT INTO event_cards(id,deck_id,title,description,steps,image_url,money_delta)
      SELECT lower(hex(randomblob(16))),?,value->>'title',value->>'description',value->>'steps',value->>'imageUrl',coalesce(value->>'moneyDelta',0)
      FROM json_each(?) WHERE EXISTS(SELECT 1 FROM event_decks WHERE id=? AND owner_id=?)`,
        )
        .bind(key, JSON.stringify(cards), key, uid),
    );
  }
  const [result] = await db.batch(statements);
  if (!result?.meta.changes) throw new ApiError('ไม่พบรายการ', 404);
  return Response.json({ id: key, name }, { status: existing ? 200 : 201 });
}
