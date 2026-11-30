// Відвідування занять (28.11, ніч — правка власниці): картки спорту й хобі в тижні, рядки на телефоні й короткий перегляд
// можна відзначити як відвідані. Відмітка — той самий settings.done (module 'hobby'), що й у панелі «статистика»,
// тож статистика оновлюється сама. Майбутні покази не відзначаються (як і в статистиці).
import type { KeyboardEvent, MouseEvent } from 'react';
import type { CalendarItem } from '../types';
import { isGoogle } from '../lib/google';
import { ICONS, Icon } from './Icon';

/** Заняття, яке можна відзначити: спорт або хобі з днем, не з Google */
export const isVisitable = (i: CalendarItem) => i.module === 'hobby' && !i.undated && !isGoogle(i);

interface Props {
  done: boolean;
  onToggle: () => void;
  /** сторона кола: 16 — картка в тижні, 18 — рядок на телефоні й короткий перегляд */
  size?: number;
  className?: string;
}

/** Коло-позначка: порожнє з контуром 1.5 ink — не відзначено; ink з білою галочкою — відвідано.
 *  Лежить усередині кнопки події, тому це span з role="checkbox", а не вкладена кнопка. */
export function VisitCheck({ done, onToggle, size = 16, className = '' }: Props) {
  const toggle = (e: MouseEvent | KeyboardEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onToggle();
  };
  return (
    <span
      role="checkbox"
      aria-checked={done}
      aria-label={done ? 'Відвідано — зняти відмітку' : 'Відзначити відвідування'}
      title={done ? 'Відвідано' : 'Відзначити відвідування'}
      tabIndex={0}
      className={'visit-check' + (done ? ' on' : '') + (className ? ' ' + className : '')}
      style={{ width: size, height: size }}
      draggable={false}
      onClick={toggle}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onDragStart={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && toggle(e)}
    >
      {done && <Icon d={ICONS.check} size={Math.round(size * 0.62)} />}
    </span>
  );
}
