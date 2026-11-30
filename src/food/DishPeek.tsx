// Компактна картка страви (29.11, макет погоджено власницею): клік по страві в календарі (тиждень, день на телефоні)
// відкриває короткий перегляд EventView у вигляді картки страви: фото на всю ширину (без фото — блок кольору
// харчування з іконкою), поверх фото ліворуч «i» (повна картка в бічній панелі «страви»), праворуч олівець, кошик, «×»;
// під фото назва й дата, посилання на рецепт, інгредієнти одним абзацом, «+ Додати задачу» і внизу
// «Надіслати в Telegram» — список покупок одним натисканням. Бічну панель «страви» й повну картку не змінено.
import { useState, type ReactNode } from 'react';
import { ICONS, Icon } from '../components/Icon';
import type { Dish } from './dishes';
import { SEND, shoppingText, telegramLink } from './DishForm';
import { extractIngredients, splitIngredient } from './ingredients';

/** «i» — суцільна, прямі краї */
export const INFO = 'M10.5 4h3v3h-3zM10.5 9.5h3V20h-3z';

/** Інгредієнти страви: записаний перелік, а якщо його немає — знайдені в описі (як у повній картці) */
export function dishIngredients(d: Dish): string[] {
  const given = (d.ingredients ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const list = given.length ? given : extractIngredients(d.note ?? '');
  const out: string[] = [];
  for (const x of list) if (!out.some((y) => y.toLowerCase() === x.toLowerCase())) out.push(x);
  return out;
}

/** Фото страви на всю ширину картки; кнопки (`tools`) лежать поверх нього */
export function DishPeekPhoto({ dish, color, text, icon, tools, onInfo }: { dish: Dish; color: string; text: string; icon: string; tools: ReactNode; onInfo: () => void }) {
  const [broken, setBroken] = useState(false);
  const photo = dish.photoUrl && !broken ? dish.photoUrl : '';
  return (
    <div className="dish-peek-photo" style={photo ? undefined : { background: color, color: text }}>
      {photo ? <img src={photo} alt="" onError={() => setBroken(true)} /> : <Icon d={icon} size={36} />}
      <div className="dish-peek-tools left">
        <button type="button" className="round-btn" aria-label="Вся інформація" title="Вся інформація" onClick={onInfo}>
          <Icon d={INFO} size={14} />
        </button>
      </div>
      <div className="dish-peek-tools">{tools}</div>
    </div>
  );
}

/** Посилання на рецепт і інгредієнти — під назвою й датою */
export function DishPeekBody({ dish }: { dish: Dish }) {
  const items = dishIngredients(dish);
  const url = dish.sourceUrl?.trim();
  return (
    <>
      {url && (
        <a className="dish-peek-link" href={url} target="_blank" rel="noopener noreferrer">
          <Icon d={ICONS.link} size={12} />
          <span>{url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}</span>
        </a>
      )}
      {items.length > 0 && (
        <div className="dish-peek-ingr">
          <h3>інгредієнти · {items.length}</h3>
          <p>
            {items
              .map((x) => {
                const { name, amount } = splitIngredient(x);
                return amount ? `${name} — ${amount}` : name;
              })
              .join(', ')}
          </p>
        </div>
      )}
    </>
  );
}

/** «Надіслати в Telegram» — список покупок тим самим текстом, що й «Надіслати покупки» в повній картці */
export function DishPeekSend({ dish }: { dish: Dish }) {
  const items = dishIngredients(dish);
  if (!items.length) return null;
  return (
    <button type="button" className="btn primary dish-peek-send" onClick={() => window.open(telegramLink(shoppingText(dish.name, items)), '_blank', 'noopener')}>
      <Icon d={SEND} size={12} />
      Надіслати в Telegram
    </button>
  );
}
