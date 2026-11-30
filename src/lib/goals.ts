// Цілі (29.11, артборди «мій календар — цілі реченням»): готові теги, розбір тексту правилами,
// підписи частоти, прогрес за період і подія для цілі з днями.
// Текст спершу розбирає ШІ (/api/goals); якщо він недоступний — правила parseGoals нижче.
import { HOBBY_FREE, HOBBY_FREE_INFO, MODULES, type CalendarItem, type ModuleInfo, type NewItem } from '../types';
import type { Goal } from '../onboarding/answers';
import { addDays, fromMinutes, startOfWeek, toISO, toMinutes, weekdayIndex } from './dates';
import { expandForDays } from './repeat';
import { timesWord } from './layout';
import { supabase } from './supabase';

export type GoalPer = Goal['per'];
export type GoalKind = Goal['kind'];

/** Ціль до збереження: з тегів, тексту або дописана вручну на кроці 2 */
export interface GoalDraft {
  key: string;
  name: string;
  n: number;
  per: GoalPer;
  kind: GoalKind;
  days?: number[];
  time?: string;
  /** кількості в тексті не було — запропоновано (пунктир) */
  guess?: boolean;
  /** частини речення, з яких узято назву й частоту, — для виділення */
  nameText?: string;
  freqText?: string;
  /** рядок, дописаний вручну на кроці 2 або у списку */
  manual?: boolean;
}

/** Найчастіші цілі (за опитуваннями про цілі на 2026 рік) — теги на кроці 1, з типовою кількістю */
export const GOAL_TAGS: { tag: string; name: string; n: number; per: GoalPer; kind: GoalKind }[] = [
  { tag: 'спорт', name: 'спорт', n: 3, per: 'week', kind: 'sport' },
  { tag: 'біг', name: 'біг', n: 2, per: 'week', kind: 'sport' },
  { tag: 'йога', name: 'йога', n: 2, per: 'week', kind: 'sport' },
  { tag: 'прогулянки', name: 'прогулянки', n: 5, per: 'week', kind: 'sport' },
  { tag: 'басейн', name: 'басейн', n: 1, per: 'week', kind: 'sport' },
  { tag: 'англійська', name: 'англійська', n: 2, per: 'week', kind: 'hobby' },
  { tag: 'читання', name: 'читання', n: 3, per: 'week', kind: 'hobby' },
  { tag: 'новий курс', name: 'новий курс', n: 1, per: 'week', kind: 'hobby' },
  { tag: 'малювання', name: 'малювання', n: 1, per: 'week', kind: 'hobby' },
  { tag: 'музика', name: 'музика', n: 1, per: 'week', kind: 'hobby' },
  { tag: 'готувати вдома', name: 'готувати вдома', n: 4, per: 'week', kind: 'hobby' },
  { tag: 'медитація', name: 'медитація', n: 5, per: 'week', kind: 'hobby' },
  { tag: 'без телефону', name: 'вечір без телефону', n: 1, per: 'week', kind: 'other' },
  { tag: 'профогляд', name: 'профогляд', n: 1, per: 'year', kind: 'other' },
  { tag: 'друзі', name: 'друзі', n: 2, per: 'month', kind: 'other' },
  { tag: 'дзвінок батькам', name: 'дзвінок батькам', n: 1, per: 'week', kind: 'other' },
  { tag: 'вечір удвох', name: 'вечір удвох', n: 2, per: 'month', kind: 'other' },
  { tag: 'театр і кіно', name: 'театр і кіно', n: 1, per: 'month', kind: 'other' },
  { tag: 'природа', name: 'природа', n: 1, per: 'month', kind: 'other' },
  { tag: 'подорожі', name: 'подорожі', n: 2, per: 'year', kind: 'other' },
  { tag: 'бюджет', name: 'бюджет', n: 1, per: 'month', kind: 'other' },
];

/** Приклад правильного запису — сірим у порожньому полі кроку 1 */
export const GOAL_EXAMPLE = 'англійська двічі на тиждень, біг тричі на тиждень, басейн по середах о 19:00, театр раз на місяць';

/** Рік цілей: у листопаді й грудні — наступний («цілі на 2027»), інакше поточний */
export function goalsYear(now = new Date()): number {
  return now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
}

/** Колір і іконка цілі — як у подій: спорт — модуль хобі, хобі — лавандовий, інше — green velvet */
export function goalLook(kind: GoalKind): ModuleInfo {
  return kind === 'sport' ? MODULES.hobby : kind === 'hobby' ? HOBBY_FREE_INFO : MODULES.other;
}
export const goalModule = (kind: GoalKind) => (kind === 'other' ? ('other' as const) : ('hobby' as const));

const PER_WORD: Record<GoalPer, string> = { week: 'на тиждень', month: 'на місяць', year: 'на рік' };
const DAY_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'];
const EVERY_DAY = ['щопонеділка', 'щовівторка', 'щосереди', 'щочетверга', 'щопʼятниці', 'щосуботи', 'щонеділі'];
const MONTH_LOC = ['січні', 'лютому', 'березні', 'квітні', 'травні', 'червні', 'липні', 'серпні', 'вересні', 'жовтні', 'листопаді', 'грудні'];

/** «рази на тиждень» — без числа (число стоїть у лічильнику) */
export function unitLabel(g: Pick<GoalDraft, 'n' | 'per' | 'days' | 'time'>): string {
  const base = `${timesWord(g.n)} ${PER_WORD[g.per]}`;
  const days = g.days?.length ? ' · ' + g.days.map((d) => DAY_SHORT[d]).join(', ') : '';
  return base + days + (g.days?.length && g.time ? ' о ' + g.time : '');
}

/** «2 рази на тиждень», «щосереди о 19:00» — підпис у списку цілей */
export function freqLabel(g: Pick<Goal, 'n' | 'per' | 'days' | 'time'>): string {
  const time = g.days?.length && g.time ? ' о ' + g.time : '';
  if (g.days?.length === 1 && g.n === 1 && g.per === 'week') return EVERY_DAY[g.days[0]] + time;
  return `${g.n} ${timesWord(g.n)} ${PER_WORD[g.per]}` + (g.days?.length ? ' · ' + g.days.map((d) => DAY_SHORT[d]).join(', ') : '') + time;
}

export const normName = (t: string) => t.trim().toLowerCase().replace(/['’`]/g, 'ʼ');

/** Відмітка цілі в день, коли її не було в календарі (30.11, статистика): ключ у settings.done */
export const goalDayKey = (name: string, iso: string) => `goal:${normName(name)}@${iso}`;

// ---------- прогрес ----------

/** Скільки разів ціль уже стоїть у календарі за період і скільки треба.
 *  Тиждень — тиждень ref; місяць — місяць ref; рік — рівномірно по місяцях, раніше на початку року:
 *  12 на рік — щомісяця по 1, 2 на рік — у січні й липні, 1 на рік — у січні (рахується місяць ref). */
export function goalPlan(g: Goal, items: CalendarItem[], ref: Date): { done: number; total: number; left: number; label: string } {
  let from: Date;
  let to: Date;
  let total = g.n;
  if (g.per === 'week') {
    from = startOfWeek(ref);
    to = addDays(from, 6);
  } else if (g.per === 'month') {
    from = new Date(ref.getFullYear(), ref.getMonth(), 1);
    to = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
  } else {
    from = new Date(ref.getFullYear(), ref.getMonth(), 1);
    to = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
    const m = ref.getMonth();
    total = Math.ceil((g.n * (m + 1)) / 12) - Math.ceil((g.n * m) / 12);
  }
  const done = countIn(g, items, from, to);
  const left = Math.max(0, total - done);
  const label = g.per === 'week' ? `ще ${left} ${timesWord(left)}` : `ще ${left} у ${MONTH_LOC[ref.getMonth()]}`;
  return { done, total, left, label };
}

/** «N з M» у вкладці «цілі»: тиждень — цей тиждень, місяць — цей місяць, рік — увесь рік */
export function goalScore(g: Goal, items: CalendarItem[], now = new Date()): { done: number; total: number } {
  if (g.per === 'year') {
    // рік цілі — той, на який її записали (у листопаді й грудні — наступний)
    const y = goalsYear(new Date(g.createdAt || now));
    return { done: countIn(g, items, new Date(y, 0, 1), new Date(y, 11, 31)), total: g.n };
  }
  const p = goalPlan(g, items, now);
  return { done: p.done, total: g.n };
}

function countIn(g: Goal, items: CalendarItem[], from: Date, to: Date): number {
  const name = normName(g.name);
  const mine = items.filter((i) => !i.undated && normName(i.title) === name);
  if (!mine.length) return 0;
  const days: Date[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const a = toISO(from);
  const b = toISO(to);
  return expandForDays(mine, days).filter((o) => o.date >= a && o.date <= b).length;
}

// ---------- подія для цілі з днями ----------

/** Ціль з днями — повторювана щотижня подія в ці дні (з часом — на годину, без — на весь день) */
export function goalEvent(g: Goal, today = new Date()): NewItem | null {
  if (!g.days?.length) return null;
  let first = today;
  for (let k = 0; k < 7; k++) {
    const d = addDays(today, k);
    if (g.days.includes(weekdayIndex(d))) {
      first = d;
      break;
    }
  }
  const timed = !!g.time;
  return {
    title: g.name,
    module: goalModule(g.kind),
    source: g.kind === 'hobby' ? HOBBY_FREE : undefined,
    date: toISO(first),
    allDay: !timed,
    start: timed ? g.time : undefined,
    end: timed ? fromMinutes(Math.min(toMinutes(g.time!) + 60, 24 * 60 - 1)) : undefined,
    repeat: { freq: 'weekly', days: [...g.days].sort() },
  };
}

// ---------- розбір тексту правилами (запасний варіант) ----------

/** Назви цілей за основою слова: «англійську» → «англійська», «бігати» → «біг» */
const NAMES: { re: RegExp; name: string; kind: GoalKind }[] = [
  { re: /англ/, name: 'англійська', kind: 'hobby' },
  { re: /німец/, name: 'німецька', kind: 'hobby' },
  { re: /польськ/, name: 'польська', kind: 'hobby' },
  { re: /іспанськ/, name: 'іспанська', kind: 'hobby' },
  { re: /франц/, name: 'французька', kind: 'hobby' },
  { re: /біга|бігу|^біг|пробіж/, name: 'біг', kind: 'sport' },
  { re: /йог/, name: 'йога', kind: 'sport' },
  { re: /розтяж/, name: 'розтяжка', kind: 'sport' },
  { re: /басейн|плава/, name: 'басейн', kind: 'sport' },
  { re: /прогулян|гуля/, name: 'прогулянки', kind: 'sport' },
  { re: /велосипед/, name: 'велосипед', kind: 'sport' },
  { re: /спорт|трену|^зал/, name: 'спорт', kind: 'sport' },
  { re: /чита|книг|книж/, name: 'читання', kind: 'hobby' },
  { re: /курс|навчан/, name: 'новий курс', kind: 'hobby' },
  { re: /малю/, name: 'малювання', kind: 'hobby' },
  { re: /музик|гітар|піаніно/, name: 'музика', kind: 'hobby' },
  { re: /готува|кулінар/, name: 'готувати вдома', kind: 'hobby' },
  { re: /медит/, name: 'медитація', kind: 'hobby' },
  { re: /телефон|соцмереж/, name: 'вечір без телефону', kind: 'other' },
  { re: /лікар|профогляд|обстеж|стоматолог/, name: 'профогляд', kind: 'other' },
  { re: /друз|подруг/, name: 'друзі', kind: 'other' },
  { re: /батьк|мам[аіу]|тат[оау]/, name: 'дзвінок батькам', kind: 'other' },
  { re: /побачен|удвох/, name: 'вечір удвох', kind: 'other' },
  { re: /театр/, name: 'театр', kind: 'other' },
  { re: /кіно/, name: 'кіно', kind: 'other' },
  { re: /виставк|музе/, name: 'виставка', kind: 'other' },
  { re: /природ|похід|поход/, name: 'природа', kind: 'other' },
  { re: /подорож|поїздк|мандр/, name: 'подорожі', kind: 'other' },
  { re: /бюджет|витрат|фінанс/, name: 'бюджет', kind: 'other' },
];

/** Тип цілі за назвою (для цілі, дописаної вручну) */
export function guessKind(name: string): GoalKind {
  const w = normName(name);
  for (const x of NAMES) if (w.split(/\s+/).some((t) => x.re.test(t))) return x.kind;
  return 'hobby';
}

const NUM: Record<string, number> = {
  один: 1, одна: 1, раз: 1, два: 2, дві: 2, двічі: 2, три: 3, тричі: 3, чотири: 4, 'пʼять': 5, шість: 6, сім: 7, вісім: 8,
  'девʼять': 9, десять: 10, дванадцять: 12, двадцять: 20, тридцять: 30, пʼятдесят: 50,
};
const LB = '(?<![а-яіїєґʼa-z\\d])';
const NUM_RE = '(\\d+|один|одна|два|дві|три|чотири|пʼять|шість|сім|вісім|девʼять|десять|дванадцять|двадцять|тридцять|пʼятдесят)';
const PER_RE = '(тиждень|місяць|рік)';
const PER_OF: Record<string, GoalPer> = { тиждень: 'week', місяць: 'month', рік: 'year' };
const DAY_RE: [RegExp, number][] = [
  [/понеділ\S*/, 0], [/вівтор\S*/, 1], [/серед\S*|середу/, 2], [/четвер\S*/, 3], [/пʼятниц\S*/, 4], [/субот\S*/, 5], [/неділ\S*/, 6],
];
const STOP = new Set([
  'хочу', 'хочеться', 'хотіла', 'хотів', 'б', 'би', 'буду', 'більше', 'почати', 'почну', 'регулярно', 'займатися', 'займатись', 'ходити', 'ходжу',
  'в', 'у', 'на', 'до', 'по', 'і', 'й', 'та', 'а', 'ще', 'також', 'мінімум', 'хоча', 'щонайменше', 'разом', 'з', 'із', 'зі', 'бодай', 'хоч',
  'раз', 'рази', 'разів', 'о', 'об', 'щоб', 'мені', 'треба', 'потрібно', 'кожного', 'кожен', 'кожну', 'дня', 'тижня',
]);

/** Текст → цілі правилами: розбиває на частини (кома, «і», «та»), у кожній шукає частоту, дні, час і назву */
export function parseGoals(text: string): GoalDraft[] {
  const out: GoalDraft[] = [];
  const parts = text
    .replace(/['’`]/g, 'ʼ')
    .split(/[,;.\n]+|\s(?:і|та|а також|а ще)\s/i)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const raw of parts) {
    let c = ' ' + raw.toLowerCase() + ' ';
    let n: number | undefined;
    let per: GoalPer | undefined;
    let freqText: string | undefined;
    let days: number[] | undefined;
    let time: string | undefined;
    const cut = (re: RegExp) => {
      const m = c.match(re);
      if (m) c = c.replace(m[0], ' ');
      return m;
    };
    // частота
    let m =
      cut(new RegExp(`${LB}${NUM_RE}\\s+(?:раз(?:и|ів)?\\s+)?(?:\\S+\\s+)?(?:на|в|у|за)\\s+${PER_RE}`)) ??
      cut(new RegExp(`${LB}(двічі|тричі|раз)\\s+(?:на|в|у|за)\\s+${PER_RE}`));
    if (m) {
      n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1]];
      per = PER_OF[m[2]];
      freqText = m[0].trim();
    } else if ((m = cut(/щоднини|щодня|кожного дня|кожен день/))) {
      n = 7;
      per = 'week';
      freqText = m[0].trim();
    } else if ((m = cut(/щотижня|щотижнево/))) {
      n = 1;
      per = 'week';
      freqText = m[0].trim();
    } else if ((m = cut(/щомісяця/))) {
      n = 1;
      per = 'month';
      freqText = m[0].trim();
    } else if ((m = cut(/щороку/))) {
      n = 1;
      per = 'year';
      freqText = m[0].trim();
    } else if ((m = cut(new RegExp(`${LB}(двічі|тричі|${NUM_RE}\\s+раз(?:и|ів))`)))) {
      const w = m[1].split(/\s+/)[0];
      n = /^\d+$/.test(w) ? Number(w) : NUM[w];
      per = 'week';
      freqText = m[0].trim();
    }
    // дні
    if ((m = cut(/у будні|в будні|по буднях|щобудня/))) days = [0, 1, 2, 3, 4];
    else if ((m = cut(/на вихідних|у вихідні|щовихідних|по вихідних/))) days = [5, 6];
    let dayText: string | undefined;
    for (const [re, idx] of DAY_RE) {
      const dm = cut(new RegExp(`(?:по\\s+|у\\s+|в\\s+|що)?(?:${re.source})`));
      if (dm) {
        days = [...(days ?? []), idx];
        dayText = (dayText ? dayText + ' ' : '') + dm[0].trim();
      }
    }
    // час
    if ((m = cut(/\s(?:о|об)\s*(\d{1,2})(?:[:.](\d{2}))?(?:\s*(?:ранку|вечора|годині))?/))) {
      let h = Number(m[1]);
      if (/вечора/.test(m[0]) && h < 12) h += 12;
      if (h <= 23) time = `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`;
    }
    if (days?.length && n === undefined) {
      n = days.length;
      per = 'week';
    }
    // назва
    const words = c.split(/\s+/).filter((w) => w && !STOP.has(w));
    if (!words.length) {
      // «йога щосереди і щосуботи о 8» — частина без назви доповнює попередню ціль
      const last = out[out.length - 1];
      if (last && days?.length) {
        last.days = [...new Set([...(last.days ?? []), ...days])].sort();
        if (last.guess || !last.freqText || last.per === 'week') last.n = Math.max(last.n, last.days.length);
        if (time) last.time = time;
        last.guess = false;
      }
      continue;
    }
    const known = NAMES.find((x) => words.some((w) => x.re.test(w)));
    const name = known ? known.name : words.slice(0, 4).join(' ');
    const nameText = known ? raw.split(/\s+/).find((w) => known.re.test(w.toLowerCase())) : words.join(' ');
    out.push({
      key: `t${out.length}${Date.now().toString(36)}`,
      name,
      n: Math.max(1, Math.min(n ?? 1, 99)),
      per: per ?? 'week',
      kind: known?.kind ?? 'hobby',
      days: days ? [...new Set(days)].sort() : undefined,
      time: days?.length ? time : undefined,
      guess: n === undefined,
      nameText: nameText?.replace(/[,.;]$/, ''),
      freqText: freqText ?? dayText,
    });
  }
  return out;
}

// ---------- розбір тексту ШІ ----------

interface RawGoal {
  name?: string;
  n?: number;
  per?: string;
  kind?: string;
  days?: number[];
  time?: string;
  guessed?: boolean;
  nameText?: string;
  freqText?: string;
}

/** Текст → цілі через /api/goals (Gemini); null — ШІ недоступний, тоді працюють правила */
export async function askGoals(text: string): Promise<GoalDraft[] | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    // Демоверсія: серверних функцій немає — одразу правила parseGoals
    if (token === 'demo') return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    const res = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ text }),
      signal: ctrl.signal,
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return null;
    const json = (await res.json()) as { goals?: RawGoal[] };
    if (!Array.isArray(json.goals)) return null;
    const out: GoalDraft[] = [];
    json.goals.forEach((r, i) => {
      const name = String(r.name ?? '').trim().toLowerCase().slice(0, 60);
      if (!name) return;
      const per: GoalPer = r.per === 'month' || r.per === 'year' ? r.per : 'week';
      const kind: GoalKind = r.kind === 'sport' || r.kind === 'other' ? r.kind : r.kind === 'hobby' ? 'hobby' : guessKind(name);
      const days = Array.isArray(r.days) ? [...new Set(r.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
      const time = typeof r.time === 'string' && /^\d{2}:\d{2}$/.test(r.time) ? r.time : undefined;
      const n = Number.isFinite(r.n) && (r.n as number) > 0 ? Math.min(Math.round(r.n as number), 99) : days.length || 1;
      out.push({
        key: `a${i}${Date.now().toString(36)}`,
        name,
        n,
        per,
        kind,
        days: days.length ? days : undefined,
        time: days.length ? time : undefined,
        guess: !!r.guessed,
        nameText: r.nameText ? String(r.nameText) : undefined,
        freqText: r.freqText ? String(r.freqText) : undefined,
      });
    });
    return out;
  } catch {
    return null;
  }
}
