export type ModuleId = 'food' | 'fop' | 'hobby' | 'pet' | 'other';

export interface ModuleInfo {
  id: ModuleId;
  name: string;
  /** фон події */
  color: string;
  /** текст на фоні події */
  text: string;
  /** насиченіша крапка/смужка */
  dot: string;
  /** іконка модуля: суцільна заливка, прямі краї (evenodd) */
  icon: string;
}

// Кольори й іконки — з прототипу «UI · Тиждень — стиль Apple»
export const MODULES: Record<ModuleId, ModuleInfo> = {
  food: {
    id: 'food',
    name: 'Харчування',
    color: '#B2DD9E',
    text: '#2D3F35',
    dot: '#6FA35A',
    icon: 'M3 3h2v5h1V3h2v5h1V3h2v8H8v10H6V11H3zM15 3h4v18h-3v-7h-1z',
  },
  fop: {
    id: 'fop',
    name: 'Звітність ФОП',
    // 28.11 (правка власниці): помаранчевий замість pink guava #FFA9A5 / #601A00 / #D2423A
    color: '#FFB36B',
    text: '#5C2600',
    dot: '#E8731A',
    icon: 'M5 2h10l5 5v15H5zM8 11h9v2H8zM8 15h9v2H8z',
  },
  hobby: {
    id: 'hobby',
    name: 'Хобі та спорт',
    color: '#EFCB84',
    text: '#2D3F35',
    dot: '#AD9547',
    icon: 'M1 9h2V7h4v10H3v-2H1zM23 9h-2V7h-4v10h4v-2h2zM7 11h10v2H7z',
  },
  pet: {
    id: 'pet',
    name: 'Улюбленець',
    color: '#2488C5',
    text: '#F6D96B',
    dot: '#2488C5',
    icon: 'M2 10h4v4H2zM7 5h4v4H7zM13 5h4v4h-4zM18 10h4v4h-4zM12 12l7 5v4H5v-4z',
  },
  other: {
    id: 'other',
    name: 'Без модуля',
    color: '#2D3F35',
    text: '#FFA9A5',
    dot: '#2D3F35',
    icon: 'M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5L5.5 21l2-7.5L2 9h7z',
  },
};

/** «хобі» (28.11, правка власниці): події модуля хобі з цією позначкою — свій колір (лавандовий #CDBDF2),
 *  іконка «малювання»; поля при створенні ті самі, що в «спорту» */
export const HOBBY_FREE = 'hobby:free';
export const HOBBY_FREE_INFO: ModuleInfo = { ...MODULES.hobby, name: 'Хобі', color: '#CDBDF2', text: '#2D3F35', dot: '#8E78D6', icon: 'M16 2l6 6L10 20H4v-6z' };
/** Колір і іконка події: модуль, а для «хобі» — його власні */
export function modOf(it: { module: ModuleId; source?: string | null }): ModuleInfo {
  return it.module === 'hobby' && it.source === HOBBY_FREE ? HOBBY_FREE_INFO : MODULES[it.module];
}

export const MODULE_ORDER: ModuleId[] = ['food', 'fop', 'hobby', 'pet', 'other'];

/** Повторення події. days — дні тижня для weekly (0 = понеділок). */
export interface Repeat {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval?: number;
  days?: number[];
  until?: string;
  /** дати ('YYYY-MM-DD'), на які повтор пропущено: змінено чи прибрано лише цю подію (18.11) */
  skip?: string[];
}

/** Одна справа в календарі. Дати — 'YYYY-MM-DD', час — 'HH:MM'. */
export interface CalendarItem {
  id: string;
  title: string;
  module: ModuleId;
  /** дата першого (або єдиного) разу */
  date: string;
  allDay: boolean;
  start?: string;
  end?: string;
  note?: string;
  repeat?: Repeat;
  /** звідки подія: 'onb:…' — створена онбордингом, порожньо — вручну */
  source?: string;
  /** справа без дати (етап 1, 18.11): лежить у «цього тижня», доки її не поставлять у календар; date — день, коли її додали */
  undated?: boolean;
  /** для повторюваної події: id серії, з якої зроблено цей показ */
  seriesId?: string;
  createdAt: string;
  updatedAt: string;
}

export type NewItem = Omit<CalendarItem, 'id' | 'createdAt' | 'updatedAt' | 'seriesId'>;

/** Задача (етап 1, 18.11): окремий список; необовʼязковий день; можна підвʼязати до події. */
export interface Task {
  id: string;
  title: string;
  /** день без часу ('YYYY-MM-DD') */
  due?: string;
  /** подія, до якої підвʼязано (для повторюваної — id серії) */
  itemId?: string;
  /** для повторюваної події — дата показу */
  itemDate?: string;
  /** коли позначено «зроблено» (ISO); виконана видно до кінця дня */
  doneAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type NewTask = Omit<Task, 'id' | 'createdAt' | 'updatedAt'>;
