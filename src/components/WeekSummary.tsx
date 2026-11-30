import { useMemo } from 'react';
import type { CalendarItem } from '../types';
import { toISO } from '../lib/dates';
import { isGoogle } from '../lib/google';
import { isBirthday } from '../lib/birthday';
import { Icon, ICONS } from './Icon';

/**
 * Зведення тижня (28.11; 28.11, вечір — ваєр власниці v8): лише три числа в один рядок —
 * усього подій на тижні, кого привітати (дні народження) і активності (спорт і хобі).
 * Пара з нулем не показується; усі нулі — блоку немає. «×» закриває блок до кінця цього тижня.
 * Щоденні повтори (ліки) і події Google не рахуються.
 */

function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

interface Props {
  days: Date[];
  /** події показаного тижня (свої й Google) */
  items: CalendarItem[];
  onClose: () => void;
  /** 29.11: «Записати цілі на РРРР» — рік, коли кнопку треба показати (грудень–січень, цілей ще немає) */
  goalsYear?: number;
  onGoals?: () => void;
}

/** Числа зведення для показаного тижня; null — показувати нічого */
export function weekSummary(days: Date[], items: CalendarItem[]) {
  const inWeek = new Set(days.map(toISO));
  const own = items.filter((i) => inWeek.has(i.date) && !isGoogle(i) && i.repeat?.freq !== 'daily');
  const bdays = own.filter((i) => isBirthday(i)).length;
  const events = own.filter((i) => !isBirthday(i));
  const total = events.length;
  const active = events.filter((i) => i.module === 'hobby').length;
  if (!total && !bdays && !active) return null;
  return { total, bdays, active };
}

export function WeekSummary({ days, items, onClose, goalsYear, onGoals }: Props) {
  const sum = useMemo(() => weekSummary(days, items), [days, items]);
  if (!sum) return null;
  return (
    <section className="wsum" aria-label="Зведення тижня">
      {sum.total > 0 && (
        <span className="wsum-n">
          <b>{sum.total}</b> {plural(sum.total, 'подію', 'події', 'подій')}
          <span className="wsum-long"> заплановано</span>
        </span>
      )}
      {sum.bdays > 0 && (
        <span className="wsum-n">
          <b>{sum.bdays}</b> <span className="wsum-long">{plural(sum.bdays, 'людину', 'людей', 'людей')} </span>привітати
        </span>
      )}
      {sum.active > 0 && (
        <span className="wsum-n">
          <b>{sum.active}</b> {plural(sum.active, 'активність', 'активності', 'активностей')}
        </span>
      )}
      {goalsYear && onGoals && (
        <button type="button" className="wsum-goals" onClick={onGoals}>
          <Icon d={ICONS.goals} size={12} />
          Записати цілі на {goalsYear}
        </button>
      )}
      <button type="button" className="round-btn wsum-close" aria-label="Закрити зведення" title="Закрити до кінця тижня" onClick={onClose}>
        <Icon d={ICONS.close} size={10} />
      </button>
    </section>
  );
}
