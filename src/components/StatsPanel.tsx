// Статистика (27.11 — звички; 30.11 — привʼязана до цілей; 30.11, пізніше — міні-календарі, артборд власниці
// «мій календар — відмічання в статистиці», варіант В): кожна ціль із settings.goals — свій місяць пн–нд,
// по два в ряд через 24. Над календарем назва цілі 16/600 і «N з M» 12 muted.
// Клітинка 16 через 3, радіус 4:
//   колір цілі — відмічено; колір цілі з білою крапкою — відмічено без плану (того дня цілі в календарі не було);
//   біла з контуром кольору цілі — заплановано (подія з назвою цілі), не відмічено;
//   світла — не заплановано (сьогодні — блакитна).
// Клік (варіант 1): будь-яка клітинка минулого чи сьогодні. Заплановано — відмічаються покази подій (settings.done,
// ключ як у «Зроблено»), тож коло на картці в тижні показує те саме; не заплановано — запис goal:<назва>@<дата>.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CalendarItem } from '../types';
import type { DoneEntry, Goal } from '../onboarding/answers';
import { ICONS, Icon } from './Icon';
import { toISO } from '../lib/dates';
import { expandForDays } from '../lib/repeat';
import { doneKey } from '../lib/today';
import { goalDayKey, goalLook, normName } from '../lib/goals';

const MONTHS = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
const WD = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WD_HEAD = ['П', 'В', 'С', 'Ч', 'П', 'С', 'Н'];
const MG = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];

/** Заняття, яке можна відмічати: подія хобі з днем (коло на картці в тижні) */
export const isHabit = (i: CalendarItem) => i.module === 'hobby' && !i.undated;

interface Props {
  goals: Goal[];
  items: CalendarItem[];
  done: DoneEntry[];
  /** відмітити показ(и) за день */
  onMark: (occ: CalendarItem[]) => void;
  /** відмітити ціль за день, коли її не було в календарі */
  onMarkGoal: (name: string, iso: string) => void;
  /** зняти відмітку (ключі settings.done) */
  onUnmark: (keys: string[]) => void;
  /** «+» — до цілей */
  onAdd: () => void;
  /** порожній стан — «Записати цілі» (крок 1) */
  onWrite: () => void;
}

type Cell =
  | { blank: true; key: string }
  | {
      blank: false;
      key: string;
      iso: string;
      num: number;
      planned: boolean;
      done: boolean;
      extra: boolean;
      future: boolean;
      today: boolean;
      list: CalendarItem[];
      tip: string;
    };

export function StatsPanel({ goals, items, done, onMark, onMarkGoal, onUnmark, onAdd, onWrite }: Props) {
  const now = new Date();
  const todayISO = toISO(now);
  // місяць: 10 попередніх, поточний і наступний
  const [ym, setYm] = useState(() => ({ y: now.getFullYear(), m: now.getMonth() }));
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [menu]);
  const months = useMemo(() => {
    const out: { y: number; m: number; label: string }[] = [];
    for (let k = -10; k <= 1; k++) {
      const d = new Date(now.getFullYear(), now.getMonth() + k, 1);
      const y = d.getFullYear();
      out.push({ y, m: d.getMonth(), label: MONTHS[d.getMonth()] + (y !== now.getFullYear() ? ' ' + y : '') });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayISO.slice(0, 7)]);
  const label = MONTHS[ym.m] + (ym.y !== now.getFullYear() ? ' ' + ym.y : '');

  const data = useMemo(() => {
    const dim = new Date(ym.y, ym.m + 1, 0).getDate();
    const days = Array.from({ length: dim }, (_, i) => new Date(ym.y, ym.m, i + 1));
    const ymISO = toISO(days[0]).slice(0, 7);
    const keys = new Set(done.map((d) => d.key));
    // календарі — цілі в порядку додавання; однакові назви — один календар
    const seen = new Set<string>();
    const list = goals.filter((g) => {
      const k = normName(g.name);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const names = new Set(list.map((g) => normName(g.name)));
    const mine = items.filter((i) => !i.undated && names.has(normName(i.title)));
    const occ = expandForDays(mine, days).filter((o) => o.date.slice(0, 7) === ymISO);
    const lead = (days[0].getDay() + 6) % 7; // скільки порожніх клітинок перед 1-м (тиждень з понеділка)
    const cals = list.map((g) => {
      const k = normName(g.name);
      const look = goalLook(g.kind);
      let dn = 0;
      let plan = 0;
      let extra = 0;
      const cells: Cell[] = [];
      for (let i = 0; i < lead; i++) cells.push({ blank: true, key: 'b' + i });
      for (const d of days) {
        const iso = toISO(d);
        const evs = occ.filter((o) => o.date === iso && normName(o.title) === k);
        const planned = evs.length > 0;
        const isDone = planned ? evs.every((o) => keys.has(doneKey(o))) : keys.has(goalDayKey(g.name, iso));
        if (planned) {
          plan++;
          if (isDone) dn++;
        } else if (isDone) extra++;
        const future = iso > todayISO;
        const state = isDone ? (planned ? 'відмічено' : 'відмічено без плану') : planned ? (future ? 'ще попереду' : 'не відмічено') : 'не заплановано';
        cells.push({
          blank: false,
          key: iso,
          iso,
          num: d.getDate(),
          planned,
          done: isDone,
          extra: isDone && !planned,
          future,
          today: iso === todayISO,
          list: evs,
          tip: `${g.name.trim()} · ${WD[d.getDay()]}, ${d.getDate()} ${MG[d.getMonth()]} · ${state}`,
        });
      }
      while (cells.length % 7) cells.push({ blank: true, key: 'e' + cells.length });
      const weeks: Cell[][] = [];
      for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
      const parts: string[] = [];
      if (plan) parts.push(`${dn} з ${plan}`);
      if (extra) parts.push(`+${extra} без плану`);
      return { key: k, name: g.name.trim(), look, weeks, dn, plan, count: parts.join(' · ') || 'не заплановано' };
    });
    return { cals };
  }, [goals, items, done, ym, todayISO]);

  const doneAll = data.cals.reduce((a, c) => a + c.dn, 0);
  const planAll = data.cals.reduce((a, c) => a + c.plan, 0);

  const click = (name: string, c: Extract<Cell, { blank: false }>) => {
    if (c.future) return;
    if (c.planned) {
      if (c.done) onUnmark(c.list.map(doneKey));
      else onMark(c.list);
    } else if (c.done) onUnmark([goalDayKey(name, c.iso)]);
    else onMarkGoal(name, c.iso);
  };

  return (
    <div className="dialog dish-dialog assistant-dialog assistant-dock stats-dialog" role="complementary" aria-labelledby="stats-title">
      <div className="dialog-head">
        <h2 id="stats-title" className="head-font">статистика</h2>
        <div className="food-head-actions">
          <button type="button" className="round-btn" aria-label="Додати ціль" title="Додати ціль" onClick={onAdd}>
            <Icon d={ICONS.plus} size={12} />
          </button>
        </div>
      </div>

      <div className="st-month-row" ref={menuRef}>
        <button type="button" className={'st-month' + (menu ? ' on' : '')} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {label}
          <Icon d={ICONS.down} size={12} />
        </button>
        {planAll > 0 && <span className="st-sum sm-sum">відмічено {doneAll} з {planAll}</span>}
        {menu && (
          <div className="task-menu st-menu" role="menu">
            {months.map((mo) => {
              const on = mo.y === ym.y && mo.m === ym.m;
              return (
                <button
                  key={mo.y + '-' + mo.m}
                  type="button"
                  role="menuitemradio"
                  aria-checked={on}
                  className={on ? 'on' : ''}
                  onClick={() => {
                    setYm({ y: mo.y, m: mo.m });
                    setMenu(false);
                  }}
                >
                  <span className="st-menu-t">{mo.label}</span>
                  {on && <Icon d={ICONS.check} size={12} />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {data.cals.length === 0 ? (
        <div className="sg-empty">
          <p className="st-empty">Цілей ще немає. Запишіть цілі — для кожної тут зʼявиться свій календар місяця з днями, коли її заплановано.</p>
          <button type="button" className="btn secondary sg-write" onClick={onWrite}>
            Записати цілі
          </button>
        </div>
      ) : (
        <div className="sm">
          <div className="sm-grid">
            {data.cals.map((cal) => (
              <section key={cal.key} className="sm-cal" aria-label={cal.name}>
                <div className="sm-head">
                  <span className="sm-name" title={cal.name}>
                    {cal.name}
                  </span>
                  <span className="sm-count">{cal.count}</span>
                </div>
                <div className="sm-month">
                  <div className="sm-week sm-wd" aria-hidden="true">
                    {WD_HEAD.map((w, i) => (
                      <span key={i}>{w}</span>
                    ))}
                  </div>
                  {cal.weeks.map((wk, wi) => (
                    <div key={wi} className="sm-week">
                      {wk.map((c) =>
                        c.blank ? (
                          <span key={c.key} className="sm-cell blank" />
                        ) : (
                          <button
                            key={c.key}
                            type="button"
                            className={'sm-cell' + (c.done ? ' done' : c.planned ? ' plan' : ' free') + (c.today ? ' today' : '')}
                            style={{ ['--gc' as string]: cal.look.color, ['--gd' as string]: cal.look.dot, ['--gt' as string]: cal.look.id === 'other' ? cal.look.text : '#fff' }}
                            aria-pressed={c.done}
                            disabled={c.future}
                            aria-label={c.tip}
                            title={c.tip}
                            onClick={() => click(cal.name, c)}
                          >
                            {c.extra && <i />}
                          </button>
                        ),
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <div className="sm-key">
            <span><b className="sm-cell done" style={{ ['--gc' as string]: '#2D3F35' }} />відмічено</span>
            <span><b className="sm-cell done" style={{ ['--gc' as string]: '#2D3F35', ['--gt' as string]: '#fff' }}><i /></b>без плану</span>
            <span><b className="sm-cell plan" style={{ ['--gd' as string]: '#2D3F35' }} />не відмічено</span>
            <span><b className="sm-cell free" />не заплановано</span>
          </div>
        </div>
      )}
    </div>
  );
}
