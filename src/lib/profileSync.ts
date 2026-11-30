import type { Answers } from '../onboarding/answers';

/**
 * Зміни налаштувань як «латки» (30.11, після огляду коду).
 *
 * Раніше кожне збереження перезаписувало весь профіль копією з цього пристрою.
 * Якщо на іншому пристрої тим часом відмітили заняття, ця відмітка зникала.
 * Тепер зберігаємо лише те, що змінилося (латку), і накладаємо її на свіжу
 * копію з бази. Списки з id (`done` — за key, `goals` — за id, `wsumClosed` —
 * за значенням) змінюються поелементно, обʼєкти (`stickers`, `google`, `fop`…) —
 * по ключах першого рівня.
 */

export type Patch =
  | { k: string; set: unknown }
  | { k: string; arr: { put: unknown[]; del: string[]; front: boolean } }
  | { k: string; obj: { put: Record<string, unknown>; del: string[] } };

type Rec = Record<string, unknown>;

const isObj = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || !a || !b || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => same(x, bb[i]));
  }
  const ka = Object.keys(a as Rec).filter((k) => (a as Rec)[k] !== undefined);
  const kb = Object.keys(b as Rec).filter((k) => (b as Rec)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same((a as Rec)[k], (b as Rec)[k]));
}

/** Ідентифікатор елемента списку: рядок чи число — саме значення, обʼєкт — key або id */
function idOf(x: unknown): string | null {
  if (typeof x === 'string' || typeof x === 'number') return 's:' + x;
  if (isObj(x)) {
    if (typeof x.key === 'string') return 'k:' + x.key;
    if (typeof x.id === 'string') return 'i:' + x.id;
  }
  return null;
}

const identifiable = (list: unknown[]) => {
  const ids = list.map(idOf);
  return ids.every((x) => x !== null) && new Set(ids).size === ids.length;
};

/** Що змінилося між base і next */
export function diff(base: Answers, next: Answers): Patch[] {
  const b = base as unknown as Rec;
  const n = next as unknown as Rec;
  const out: Patch[] = [];
  for (const k of new Set([...Object.keys(b), ...Object.keys(n)])) {
    const bv = b[k];
    const nv = n[k];
    if (same(bv, nv)) continue;
    if (Array.isArray(bv) && Array.isArray(nv) && identifiable(bv) && identifiable(nv)) {
      const old = new Map(bv.map((x) => [idOf(x)!, x]));
      const put = nv.filter((x) => !old.has(idOf(x)!) || !same(old.get(idOf(x)!), x));
      const keep = new Set(nv.map((x) => idOf(x)!));
      const del = [...old.keys()].filter((id) => !keep.has(id));
      // нові елементи на початку списку (як у «Зроблено») лишаються на початку
      const front = nv.length > 0 && !old.has(idOf(nv[0])!);
      out.push({ k, arr: { put, del, front } });
    } else if (isObj(bv) && isObj(nv)) {
      const put: Rec = {};
      const del: string[] = [];
      for (const sk of new Set([...Object.keys(bv), ...Object.keys(nv)])) {
        if (same(bv[sk], nv[sk])) continue;
        if (nv[sk] === undefined) del.push(sk);
        else put[sk] = nv[sk];
      }
      out.push({ k, obj: { put, del } });
    } else {
      out.push({ k, set: nv });
    }
  }
  return out;
}

/** Накладає латки на налаштування (зазвичай — на свіжу копію з бази) */
export function apply(target: Answers, patches: Patch[]): Answers {
  const t: Rec = { ...(target as unknown as Rec) };
  for (const p of patches) {
    if ('set' in p) {
      t[p.k] = p.set;
    } else if ('arr' in p) {
      const cur = Array.isArray(t[p.k]) ? (t[p.k] as unknown[]) : [];
      const del = new Set(p.arr.del);
      const put = new Map(p.arr.put.map((x) => [idOf(x), x]));
      const kept = cur.filter((x) => !del.has(idOf(x) ?? '')).map((x) => {
        const id = idOf(x);
        if (id !== null && put.has(id)) {
          const v = put.get(id);
          put.delete(id);
          return v;
        }
        return x;
      });
      const added = [...put.values()];
      t[p.k] = p.arr.front ? [...added, ...kept] : [...kept, ...added];
    } else {
      const cur = isObj(t[p.k]) ? (t[p.k] as Rec) : {};
      const nextObj: Rec = { ...cur, ...p.obj.put };
      for (const sk of p.obj.del) delete nextObj[sk];
      t[p.k] = nextObj;
    }
  }
  return t as unknown as Answers;
}

/** Черга латок, які ще не дійшли до бази (localStorage, як черга подій) */
export interface ProfileOp {
  patches: Patch[];
  /** позначити онбординг пройденим */
  finished?: boolean;
}

const qKey = (userId: string) => `miy-kalendar:outbox:profiles:${userId}`;

export function readQueue(userId: string): ProfileOp[] {
  try {
    const v = JSON.parse(localStorage.getItem(qKey(userId)) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeQueue(userId: string, ops: ProfileOp[]) {
  try {
    if (ops.length) localStorage.setItem(qKey(userId), JSON.stringify(ops));
    else localStorage.removeItem(qKey(userId));
  } catch {
    // сховище недоступне — черга житиме лише до перезавантаження
    memQueue.set(userId, ops);
    return;
  }
  memQueue.delete(userId);
}

/** Запасна черга в памʼяті, якщо localStorage не працює (приватний режим) */
const memQueue = new Map<string, ProfileOp[]>();

export function queue(userId: string): ProfileOp[] {
  return memQueue.get(userId) ?? readQueue(userId);
}
