// Цілі (29.11, артборди «мій календар — цілі реченням», погоджено власницею): картка правого меню (на телефоні — вікно знизу).
// Крок 1 — поле на всю вільну висоту без рамок (одразу курсор, сірим — приклад правильного запису), опис 12,
// унизу біля «Далі» — «або оберіть готові» теги. Крок 2 «як часто» — один список з тегів і тексту:
// лічильник «− N +» і одиниця (тиждень / місяць / рік); після тексту зверху речення з виділеним; «+ Додати ціль».
// Зі збереженими цілями — «цілі РРРР»: опис під заголовком, кожна ціль — біла картка з «N з M», «+ Додати ціль»
// і «Написати ще цілі текстом». Хрестиків на кроках немає (правка власниці).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Goal } from '../onboarding/answers';
import {
  GOAL_EXAMPLE,
  GOAL_TAGS,
  askGoals,
  freqLabel,
  goalLook,
  guessKind,
  normName,
  parseGoals,
  unitLabel,
  type GoalDraft,
  type GoalPer,
} from '../lib/goals';
import { ICONS, Icon } from './Icon';

interface Props {
  goals: Goal[];
  year: number;
  /** «N з M» для цілі */
  score: (g: Goal) => { done: number; total: number };
  /** зростає — відкрити крок 1 (кнопка «Записати цілі» у зведенні тижня) */
  startKey: number;
  /** зберегти цілі; true — збережено */
  onSave: (drafts: GoalDraft[]) => void;
  /** телефон: вікно знизу */
  phone?: boolean;
  onClose?: () => void;
}

type View = 'list' | 'step1' | 'step2';
const PER_OPTIONS: { v: GoalPer; label: string }[] = [
  { v: 'week', label: 'на тиждень' },
  { v: 'month', label: 'на місяць' },
  { v: 'year', label: 'на рік' },
];
let seq = 0;
const key = () => `g${Date.now().toString(36)}${(seq++).toString(36)}`;

function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

export function GoalsPanel({ goals, year, score, startKey, onSave, phone, onClose }: Props) {
  const [view, setView] = useState<View>(goals.length ? 'list' : 'step1');
  const [text, setText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<GoalDraft[]>([]);
  const [fromText, setFromText] = useState('');
  const [found, setFound] = useState(0);
  const [busy, setBusy] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setView('step1');
    setText('');
    setTags([]);
  }, [startKey]);

  const toggleTag = (t: string) => setTags((v) => (v.includes(t) ? v.filter((x) => x !== t) : [...v, t]));
  const ready = !!text.trim() || tags.length > 0;

  const next = async () => {
    if (!ready || busy) return;
    const fromTags: GoalDraft[] = GOAL_TAGS.filter((t) => tags.includes(t.tag)).map((t) => ({ key: key(), name: t.name, n: t.n, per: t.per, kind: t.kind }));
    let parsed: GoalDraft[] = [];
    const t = text.trim();
    if (t) {
      setBusy(true);
      parsed = (await askGoals(t)) ?? parseGoals(t);
      setBusy(false);
    }
    // дублі (той самий тег і в тексті) — лишається варіант з тексту
    const names = new Set(parsed.map((d) => normName(d.name)));
    setDrafts([...fromTags.filter((d) => !names.has(normName(d.name))), ...parsed]);
    setFromText(t);
    setFound(parsed.length);
    setView('step2');
  };

  const change = (k: string, patch: Partial<GoalDraft>) => setDrafts((v) => v.map((d) => (d.key === k ? { ...d, ...patch, guess: patch.n !== undefined ? false : d.guess } : d)));
  const step = (d: GoalDraft, by: number) => {
    const n = d.n + by;
    if (n <= 0) setDrafts((v) => v.filter((x) => x.key !== d.key));
    else change(d.key, { n: Math.min(n, 99) });
  };
  const addRow = () => setDrafts((v) => [...v, { key: key(), name: '', n: 1, per: 'week', kind: 'hobby', manual: true }]);
  const valid = drafts.filter((d) => d.name.trim() && d.n > 0);
  const save = () => {
    if (!valid.length) return;
    onSave(valid.map((d) => (d.manual ? { ...d, name: d.name.trim().toLowerCase(), kind: guessKind(d.name) } : d)));
    setDrafts([]);
    setText('');
    setTags([]);
    setView('list');
  };

  // ---------- список цілей: свій рядок ----------
  const [adding, setAdding] = useState<GoalDraft | null>(null);
  const saveOne = () => {
    if (!adding?.name.trim()) return;
    onSave([{ ...adding, name: adding.name.trim().toLowerCase(), kind: guessKind(adding.name) }]);
    setAdding(null);
  };

  const head = (title: string, stepN?: 1 | 2) => (
    <div className="gl-head">
      <h2 id="goals-title" className="head-font">{title}</h2>
      {stepN && (
        <div className="gl-step">
          <span>крок {stepN} з 2</span>
          <span className="gl-bar">
            <i style={{ width: stepN === 1 ? '50%' : '100%' }} />
          </span>
        </div>
      )}
    </div>
  );

  let body: ReactNode;
  if (view === 'step1') {
    body = (
      <>
        {head(`цілі на ${year}`, 1)}
        <p className="gl-desc">
          Напишіть, <b>що</b> хочете робити регулярно і <b>як часто</b> — разів на тиждень, на місяць чи на рік. Кілька цілей — через кому. День і час можна
          додати, якщо вони важливі.
        </p>
        <label className="gl-text-wrap">
          <span className="sr-only">Ваші цілі</span>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
          <textarea
            className="gl-text"
            autoFocus
            value={text}
            placeholder={GOAL_EXAMPLE}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void next();
            }}
          />
        </label>
        <div className="gl-tags-block">
          <div className="gl-tags-label">або оберіть готові</div>
          <div className="gl-tags">
            {GOAL_TAGS.map((t) => {
              const on = tags.includes(t.tag);
              return (
                <button key={t.tag} type="button" className={'gl-tag' + (on ? ' on' : '')} aria-pressed={on} onClick={() => toggleTag(t.tag)}>
                  {on && <Icon d={ICONS.check} size={10} />}
                  {t.tag}
                </button>
              );
            })}
          </div>
        </div>
        <div className="gl-foot">
          <span className="gl-count">{tags.length ? `Обрано ${tags.length}` : ''}</span>
          <button type="button" className="btn primary gl-btn" disabled={!ready || busy} onClick={() => void next()}>
            {busy ? 'Розбираю текст…' : 'Далі'}
          </button>
        </div>
      </>
    );
  } else if (view === 'step2') {
    const guessed = drafts.some((d) => d.guess);
    body = (
      <>
        {head('як часто', 2)}
        <div className="gl-scroll">
          <p className="gl-desc">
            {fromText
              ? `З тексту знайдено ${found} ${plural(found, 'ціль', 'цілі', 'цілей')}. Перевірте кількість — її можна змінити.`
              : 'Для кожної цілі — звична кількість. Змініть, якщо треба.'}
          </p>
          {fromText && <Sentence text={fromText} drafts={drafts} />}
          <div className="gl-rows">
            {drafts.map((d) => (
              <DraftRow key={d.key} d={d} onName={(name) => change(d.key, { name })} onPer={(per) => change(d.key, { per })} onStep={(by) => step(d, by)} />
            ))}
          </div>
          <button type="button" className="text-add" onClick={addRow}>
            <Icon d={ICONS.plus} size={12} />
            Додати ціль
          </button>
          {guessed && <div className="gl-hint">Пунктир — кількості в тексті немає, календар пропонує сам.</div>}
        </div>
        <div className="gl-foot">
          <button type="button" className="round-btn gl-back" aria-label="Назад" title="Назад" onClick={() => setView('step1')}>
            <Icon d={ICONS.prev} size={14} />
          </button>
          <span className="gl-count" />
          <button type="button" className="btn primary gl-btn" disabled={!valid.length} onClick={save}>
            Додати {valid.length} {plural(valid.length, 'ціль', 'цілі', 'цілей')}
          </button>
        </div>
      </>
    );
  } else {
    body = (
      <>
        {head(`цілі ${year}`)}
        <p className="gl-desc">Цілі без днів щотижня зʼявляються в рядку «цього тижня». Перетягніть у день — і ціль заплановано.</p>
        <div className="gl-scroll">
          <div className="gl-list">
            {goals.map((g) => {
              const m = goalLook(g.kind);
              const s = score(g);
              return (
                <div key={g.id} className="gl-card">
                  <span className="gl-tile" style={{ background: m.color, color: m.text }}>
                    <Icon d={m.icon} size={16} />
                  </span>
                  <span className="gl-card-text">
                    <span className="gl-name">{g.name}</span>
                    <span className="gl-sub">{freqLabel(g)}</span>
                  </span>
                  <span className="gl-score">
                    {s.done} з {s.total}
                  </span>
                </div>
              );
            })}
            {adding && (
              <div className="gl-card gl-card-add">
                <DraftRow d={adding} onName={(name) => setAdding({ ...adding, name })} onPer={(per) => setAdding({ ...adding, per })} onStep={(by) => setAdding({ ...adding, n: Math.max(1, Math.min(99, adding.n + by)) })} onEnter={saveOne} />
                <div className="gl-card-actions">
                  <button type="button" className="btn secondary small" onClick={() => setAdding(null)}>
                    Скасувати
                  </button>
                  <button type="button" className="btn primary small" disabled={!adding.name.trim()} onClick={saveOne}>
                    Додати
                  </button>
                </div>
              </div>
            )}
          </div>
          {!adding && (
            <button type="button" className="text-add" onClick={() => setAdding({ key: key(), name: '', n: 1, per: 'week', kind: 'hobby', manual: true })}>
              <Icon d={ICONS.plus} size={12} />
              Додати ціль
            </button>
          )}
        </div>
        <button type="button" className="text-add gl-more" onClick={() => setView('step1')}>
          Написати ще цілі текстом
        </button>
      </>
    );
  }

  const cls = 'dialog dish-dialog assistant-dialog goals-dialog' + (phone ? '' : ' assistant-dock') + ' gl-' + view;
  if (phone)
    return (
      <div className="overlay dish-overlay asst-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
        <div className={cls} role="dialog" aria-labelledby="goals-title" onKeyDown={(e) => e.key === 'Escape' && onClose?.()}>
          {body}
        </div>
      </div>
    );
  return (
    <div className={cls} role="complementary" aria-labelledby="goals-title">
      {body}
    </div>
  );
}

/** Рядок цілі на кроці 2 (і свій рядок у списку): плитка, назва (своя — поле), одиниця, «− N +» */
function DraftRow({ d, onName, onPer, onStep, onEnter }: { d: GoalDraft; onName: (s: string) => void; onPer: (p: GoalPer) => void; onStep: (by: number) => void; onEnter?: () => void }) {
  const m = goalLook(d.manual ? guessKind(d.name || '-') : d.kind);
  return (
    <div className="gl-row">
      {d.manual && !d.name.trim() ? (
        <span className="gl-tile gl-tile-empty" aria-hidden="true" />
      ) : (
        <span className="gl-tile" style={{ background: m.color, color: m.text }}>
          <Icon d={m.icon} size={16} />
        </span>
      )}
      <span className="gl-row-text">
        {d.manual ? (
          // eslint-disable-next-line jsx-a11y/no-autofocus
          <input
            className="gl-name-input"
            autoFocus
            value={d.name}
            placeholder="назва цілі"
            aria-label="Назва цілі"
            onChange={(e) => onName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
          />
        ) : (
          <span className="gl-name">{d.name}</span>
        )}
        <span className="gl-unit">
          {unitLabel(d)}
          <Icon d={ICONS.down} size={9} />
          <select aria-label="Період" value={d.per} onChange={(e) => onPer(e.target.value as GoalPer)}>
            {PER_OPTIONS.map((o) => (
              <option key={o.v} value={o.v}>
                {o.label}
              </option>
            ))}
          </select>
        </span>
      </span>
      <span className="gl-stepper">
        <button type="button" aria-label="Менше" onClick={() => onStep(-1)}>
          <Icon d={MINUS} size={10} />
        </button>
        <span className={'gl-n' + (d.guess ? ' guess' : '')}>{d.n}</span>
        <button type="button" aria-label="Більше" onClick={() => onStep(1)}>
          <Icon d={ICONS.plus} size={10} />
        </button>
      </span>
    </div>
  );
}
const MINUS = 'M3 10.5h18v3H3z';

/** Речення з виділеним: назви — тлом кольору цілі, частота й дні — пунктирним підкресленням */
function Sentence({ text, drafts }: { text: string; drafts: GoalDraft[] }) {
  const parts = useMemo(() => {
    const low = text.toLowerCase();
    const marks: { from: number; to: number; kind: 'name' | 'freq'; color?: string; fg?: string }[] = [];
    const place = (frag: string | undefined, kind: 'name' | 'freq', color?: string, fg?: string) => {
      if (!frag) return;
      let at = low.indexOf(frag.toLowerCase());
      while (at >= 0 && marks.some((x) => at < x.to && at + frag.length > x.from)) at = low.indexOf(frag.toLowerCase(), at + 1);
      if (at >= 0) marks.push({ from: at, to: at + frag.length, kind, color, fg });
    };
    for (const d of drafts) {
      const m = goalLook(d.kind);
      const tint = d.kind === 'other' ? m.color : `color-mix(in srgb, ${m.color} 55%, #fff)`;
      place(d.nameText, 'name', tint, d.kind === 'other' ? m.text : undefined);
      place(d.freqText, 'freq');
    }
    marks.sort((a, b) => a.from - b.from);
    const out: ReactNode[] = [];
    let i = 0;
    marks.forEach((mk, n) => {
      if (mk.from > i) out.push(text.slice(i, mk.from));
      const s = text.slice(mk.from, mk.to);
      out.push(
        mk.kind === 'name' ? (
          <mark key={n} className="gl-mark-name" style={{ background: mk.color, color: mk.fg }}>
            {s}
          </mark>
        ) : (
          <b key={n} className="gl-mark-freq">
            {s}
          </b>
        ),
      );
      i = mk.to;
    });
    if (i < text.length) out.push(text.slice(i));
    return out;
  }, [text, drafts]);
  return <div className="gl-sentence">{parts}</div>;
}
