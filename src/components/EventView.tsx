// Короткий перегляд події (16.11): клік по події в календарі відкриває невелику картку з записом
// і двома діями — «Змінити» (відкриває бічну панель, як при створенні) та «Видалити».
// На ноутбуці картка стоїть поруч із подією, на телефоні — вікно знизу.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { modOf, type CalendarItem } from '../types';
import { DAYS_FULL, MONTHS_GEN, fromISO, weekdayIndex } from '../lib/dates';
import { describeRepeat } from '../lib/repeat';
import type { Scope } from '../lib/series';
import { ICONS, Icon } from './Icon';
import { isBirthday } from '../lib/birthday';
import type { Dish } from '../food/dishes';
import { DishPeekBody, DishPeekPhoto, DishPeekSend } from '../food/DishPeek';

export interface Anchor {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Props {
  item: CalendarItem;
  /** дата показу повторюваної події, на який натиснули (18.11): її й показуємо, з неї й рахуємо «лише цю» */
  occ?: string;
  /** подія з Google Календаря (18.11): лише перегляд, без олівця й кошика */
  readOnly?: boolean;
  anchor?: Anchor;
  phone: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: (scope?: Scope) => void;
  /** задачі події — чекліст (етап 1, 18.11) */
  extra?: ReactNode;
  /** страва з бібліотеки (29.11): короткий перегляд стає компактною карткою страви (src/food/DishPeek.tsx) */
  dish?: Dish;
  /** «i» на фото страви — повна картка в бічній панелі «страви» */
  onInfo?: () => void;
  /** свої події, крім страв (28.11, ніч): угорі смуга кольору модуля з патерном з маленьких іконок, на ній круглі кнопки */
  hero?: boolean;
  /** спорт і хобі: відвідування цього показу (сьогодні й у минулому) — велика кнопка внизу */
  visit?: { done: boolean; onToggle: () => void };
}

/** Олівець (редагувати) і кошик (видалити): суцільні, прямі краї */
const PENCIL = 'M14.5 3 21 9.5 9.5 21H3v-6.5zM5 15.3V19h3.7z';
const TRASH = 'M9 2h6v2h6v3H3V4h6zM5 9h14v13H5zM9 12v7h2v-7zM13 12v7h2v-7z';
const WIDTH = 320;
const GAP = 8;

/** Шапка короткого перегляду (28.11, ніч — правка власниці): патерн з маленьких іконок модуля (12 px, сітка 40 зі зсувом)
 *  кольору тексту модуля; на темних тлах (улюбленець, «інше») — помітніше. */
function heroPattern(icon: string, color: string, module: string): string {
  const op = module === 'pet' || module === 'other' ? 0.3 : 0.16;
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'><g fill='${color}' fill-opacity='${op}'>` +
    `<path transform='translate(4 4) scale(.5)' d='${icon}'/><path transform='translate(24 24) scale(.5)' d='${icon}'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function dateLine(item: CalendarItem, occ?: string): string {
  const d = fromISO(occ ?? item.date);
  const day = `${DAYS_FULL[weekdayIndex(d)]}, ${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
  if (item.allDay) return `${day} · весь день`;
  // страва (16.11, 19:37): час для неї не встановлюють — лише дата
  if (item.module === 'food' && item.source?.startsWith('dish:')) return day;
  return `${day} · ${item.start}${item.end ? `–${item.end}` : ''}`;
}

export function EventView({ item, occ, readOnly, anchor, phone, onClose, onEdit, onDelete, extra, dish, onInfo, hero, visit }: Props) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // Повторювана подія (18.11): кошик спершу питає, що прибрати — лише цю, цю й наступні чи всі
  const [askDelete, setAskDelete] = useState(false);
  const series = !!item.repeat && !!occ;
  const ref = useRef<HTMLDivElement>(null);
  const m = modOf(item);
  // вітання (28.11, ніч — правка власниці): смуга кольору вітання, як капсули імен у тижні й плитка «вітання» в переліку
  const hm = isBirthday(item) ? { color: '#601A00', text: '#FFA9A5', icon: ICONS.gift } : m;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // у полі (нова задача в чеклісті) клавіші — для тексту, а не для вікна
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === 'Escape') onClose();
      // Delete / Backspace (18.11) — як кошик: повторювана спершу питає, що прибрати
      if ((e.key === 'Delete' || e.key === 'Backspace') && !readOnly) {
        e.preventDefault();
        if (series) setAskDelete(true);
        else onDelete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onDelete, series, readOnly]);

  // Ставимо картку праворуч від події, а якщо не вміщається — ліворуч; не виходимо за межі екрана
  useLayoutEffect(() => {
    if (phone || !ref.current) return;
    const h = ref.current.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!anchor) return setPos({ left: Math.max(16, (vw - WIDTH) / 2), top: Math.max(16, (vh - h) / 2) });
    let left = anchor.right + GAP;
    if (left + WIDTH > vw - 16) left = anchor.left - GAP - WIDTH;
    left = Math.min(Math.max(16, left), vw - WIDTH - 16);
    const top = Math.min(Math.max(16, anchor.top), vh - h - 16);
    setPos({ left, top });
  }, [anchor, phone]);

  const style = phone ? undefined : { left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? ('visible' as const) : ('hidden' as const) };

  // Олівець, кошик і «×»: у звичайній події — рядком угорі, у страви (29.11) — поверх фото праворуч
  const tools = (
    <>
      {!readOnly && (
        <>
          <button type="button" className="round-btn" aria-label="Змінити" title="Змінити" onClick={onEdit}>
            <Icon d={PENCIL} size={14} />
          </button>
          <button
            type="button"
            className={'round-btn' + (askDelete ? ' on' : '')}
            aria-label="Видалити"
            title="Видалити"
            aria-expanded={series ? askDelete : undefined}
            onClick={() => (series ? setAskDelete((v) => !v) : onDelete())}
          >
            <Icon d={TRASH} size={14} />
          </button>
        </>
      )}
      <button type="button" className="round-btn" aria-label="Закрити" title="Закрити" onClick={onClose}>
        <Icon d={ICONS.close} size={12} />
      </button>
    </>
  );

  const title = (
    <div className="event-view-text">
      <h2 id="ev-title">{item.title}</h2>
      <p>{dateLine(item, occ)}</p>
    </div>
  );

  const scopeAsk = askDelete && (
    <div className="scope-ask" role="group" aria-label="Що видалити">
      <p className="scope-ask-title">видалити повторювану подію</p>
      {(['one', 'following', 'all'] as Scope[]).map((s) => (
        <button type="button" key={s} className="scope-ask-btn" onClick={() => onDelete(s)}>
          {s === 'one' ? 'Лише цю' : s === 'following' ? 'Цю й наступні' : 'Усі повтори'}
        </button>
      ))}
    </div>
  );

  return (
    <div className={'event-view-overlay' + (phone ? ' phone' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={'event-view' + (dish ? ' dish-peek' : '')} style={style} role="dialog" aria-labelledby="ev-title">
        {dish ? (
          <>
            <DishPeekPhoto dish={dish} color={m.color} text={m.text} icon={m.icon} tools={tools} onInfo={onInfo ?? onEdit} />
            <div className="dish-peek-in">
              {title}
              <DishPeekBody dish={dish} />
              {extra}
              {scopeAsk}
              <DishPeekSend dish={dish} />
            </div>
          </>
        ) : (
          <>
            {hero ? (
              <div className="ev-hero" style={{ backgroundColor: hm.color, color: hm.text, backgroundImage: heroPattern(hm.icon, hm.text, item.module) }}>
                <div className="event-view-tools">{tools}</div>
              </div>
            ) : (
              <div className="event-view-tools">{tools}</div>
            )}

            <div className="event-view-head">
              {hero ? null : readOnly ? (
                <span className="event-view-tile google-tile" aria-hidden="true">
                  G
                </span>
              ) : (
                <span className="event-view-tile" style={{ background: m.color, color: m.text }}>
                  <Icon d={m.icon} size={16} />
                </span>
              )}
              {title}
            </div>

            {readOnly && <p className="event-view-row muted-row">з Google Календаря · лише перегляд</p>}
            {(item.repeat || item.note) && (
              <div className="event-view-body">
                {item.repeat && <p className="event-view-row">{'повторюється: ' + describeRepeat(item.repeat)}</p>}
                {item.note && <p className="event-view-row">{item.note}</p>}
              </div>
            )}

            {extra}
            {visit && (
              <button
                type="button"
                aria-pressed={visit.done}
                className={'btn secondary ev-visit-btn' + (visit.done ? ' on' : '')}
                title={visit.done ? 'Зняти відмітку' : undefined}
                onClick={visit.onToggle}
              >
                <span className="ev-visit-ic" aria-hidden="true">
                  <Icon d={ICONS.check} size={visit.done ? 10 : 14} />
                </span>
                {visit.done ? 'Відвідано' : 'Відзначити відвідування'}
              </button>
            )}

            {scopeAsk}
          </>
        )}
      </div>
    </div>
  );
}
