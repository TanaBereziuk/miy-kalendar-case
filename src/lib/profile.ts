import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { withDefaults, type Answers } from '../onboarding/answers';
import { apply, diff, queue, writeQueue, type ProfileOp } from './profileSync';

/**
 * Профіль користувача: відповіді онбордингу й налаштування (таблиця public.profiles).
 *
 * 30.11 (після огляду коду): зміни більше не перезаписують увесь профіль.
 * Кожна зміна — латка (`profileSync.ts`) у черзі на цьому пристрої; на екрані її видно одразу.
 * Перед записом беремо свіжу копію з бази, накладаємо латки й записуємо лише якщо
 * за цей час ніхто інший профіль не змінив (перевірка за updated_at), інакше пробуємо ще раз.
 * Без інтернету латки чекають у черзі й надсилаються, щойно звʼязок повернеться.
 */
export type ProfileState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; answers: Answers; onboarded: boolean };

interface Server {
  answers: Answers;
  onboarded: boolean;
}

/** Тимчасові збої: немає мережі, сервер зайнятий, сесія оновлюється. Їх повторюємо. */
const transient = (status: number) => status === 0 || status === 401 || status === 408 || status === 429 || status >= 500;
const RETRY_MS = 20000;
const COLS = 'settings, onboarded_at, updated_at';

export function useProfile(userId: string) {
  const [state, setState] = useState<ProfileState>({ status: 'loading' });
  /** є зміни, які чекають на інтернет */
  const [offline, setOffline] = useState(false);
  /** база відхилила зміну налаштувань */
  const [rejected, setRejected] = useState(false);
  const server = useRef<Server | null>(null);
  /** те, що зараз на екрані: копія з бази + латки з черги */
  const shown = useRef<Answers | null>(null);
  const running = useRef<Promise<boolean> | null>(null);

  const publish = useCallback(() => {
    const s = server.current;
    if (!s) return;
    const ops = queue(userId);
    const answers = apply(s.answers, ops.flatMap((o) => o.patches));
    shown.current = answers;
    setState({ status: 'ready', answers, onboarded: s.onboarded || ops.some((o) => o.finished) });
    setOffline(ops.length > 0);
  }, [userId]);

  const take = useCallback((row: { settings: unknown; onboarded_at: string | null } | null) => {
    server.current = {
      answers: withDefaults(row?.settings as Partial<Answers> | undefined),
      onboarded: !!row?.onboarded_at,
    };
  }, []);

  /** Надсилає латки з черги. false — база відхилила зміну. */
  const flush = useCallback((): Promise<boolean> => {
    if (running.current) return running.current.then(() => flushOnce());
    return flushOnce();

    function flushOnce(): Promise<boolean> {
      const p = (async () => {
        let ok = true;
        for (let attempt = 0; attempt < 6; attempt++) {
          const ops: ProfileOp[] = queue(userId);
          if (!ops.length) break;
          let res;
          try {
            res = await supabase.from('profiles').select(COLS).eq('user_id', userId).maybeSingle();
          } catch {
            break; // немає мережі — спробуємо пізніше
          }
          if (res.error) break;
          const row = res.data as { settings: unknown; onboarded_at: string | null; updated_at: string } | null;
          take(row);
          const merged = apply(server.current!.answers, ops.flatMap((o) => o.patches));
          const finished = ops.some((o) => o.finished);
          const now = new Date().toISOString();
          let wr;
          try {
            wr = row
              ? await supabase
                  .from('profiles')
                  .update({ settings: merged, ...(finished && !row.onboarded_at ? { onboarded_at: now } : {}) })
                  .eq('user_id', userId)
                  .eq('updated_at', row.updated_at)
                  .select(COLS)
              : await supabase
                  .from('profiles')
                  .insert({ user_id: userId, settings: merged, ...(finished ? { onboarded_at: now } : {}) })
                  .select(COLS);
          } catch {
            break;
          }
          if (wr.error) {
            if (wr.error.code === '23505') continue; // профіль щойно створив інший пристрій — ще раз
            if (transient(wr.status)) break;
            // база відхилила — прибираємо ці зміни, на екрані — те, що в базі
            writeQueue(userId, queue(userId).slice(ops.length));
            setRejected(true);
            ok = false;
            continue;
          }
          const saved = (wr.data as { settings: unknown; onboarded_at: string | null }[] | null)?.[0];
          if (!saved) continue; // профіль змінили на іншому пристрої — накладаємо латки на свіжу копію ще раз
          take(saved);
          // нові латки лише дописуються в кінець, тож надіслані — перші
          writeQueue(userId, queue(userId).slice(ops.length));
        }
        publish();
        return ok;
      })().finally(() => {
        if (running.current === p) running.current = null;
      });
      running.current = p;
      return p;
    }
  }, [userId, take, publish]);

  const load = useCallback(async () => {
    if (queue(userId).length) await flush();
    const { data, error } = await supabase.from('profiles').select(COLS).eq('user_id', userId).maybeSingle();
    if (error) {
      // уже показані налаштування лишаються; помилка — лише якщо показувати нічого
      if (!server.current) setState({ status: 'error' });
      return;
    }
    take(data);
    publish();
  }, [userId, flush, take, publish]);

  useEffect(() => {
    load();
    // Інший пристрій міг змінити налаштування: оновлюємо, коли повертаєтесь на вкладку чи зʼявляється інтернет
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', load);
    const timer = window.setInterval(() => {
      if (queue(userId).length) void flush();
    }, RETRY_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', load);
      window.clearInterval(timer);
    };
  }, [userId, load, flush]);

  /** Зберігає відповіді; finished = позначити онбординг пройденим. Зміна видна одразу. */
  const save = useCallback(
    async (answers: Answers, finished: boolean) => {
      if (!server.current || !shown.current) return false;
      const patches = diff(shown.current, answers);
      if (!patches.length && !finished) return true;
      writeQueue(userId, [...queue(userId), { patches, ...(finished ? { finished } : {}) }]);
      publish();
      return flush();
    },
    [userId, publish, flush],
  );

  return { state, save, reload: load, offline, rejected, dismissRejected: () => setRejected(false) };
}
