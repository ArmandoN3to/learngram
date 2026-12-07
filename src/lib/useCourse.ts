import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { del, get, set } from 'idb-keyval';
import { useApp, type Course } from '../store';
import { buildOutline } from './outline';
import type { Item } from './telegram';

/** Carregado sob demanda: a biblioteca abre (com o cache) antes do GramJS chegar. */
const telegram = () => import('./telegram');

const itemsKey = (id: string) => `items:${id}`;
const avatarKey = (id: string) => `avatar:${id}`;

export async function forgetCourseCache(id: string) {
  await Promise.all([del(itemsKey(id)), del(avatarKey(id))]);
}

/** Carrega as aulas do curso: primeiro do cache local, depois busca as novas no Telegram. */
export function useCourseItems(course: Course | undefined) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const running = useRef(false);
  const updateCourse = useApp((s) => s.updateCourse);

  const sync = useCallback(
    async (full = false) => {
      if (!course || running.current) return;
      running.current = true;
      setSyncing(true);
      setError(null);
      try {
        const cached = full ? undefined : ((await get(itemsKey(course.id))) as Item[] | undefined);
        if (cached) setItems(cached);
        const minId = cached?.length ? Math.max(...cached.map((i) => i.id)) : 0;
        if (!cached) setProgress({ done: 0, total: 1 });
        const { fetchItems } = await telegram();
        const fresh = await fetchItems(course, minId, (done, total) => !cached && setProgress({ done, total }));
        const all = [...(cached ?? []), ...fresh];
        setItems(all);
        await set(itemsKey(course.id), all);
      } catch (e) {
        setError((await telegram()).friendlyError(e));
      } finally {
        running.current = false;
        setSyncing(false);
        setProgress(null);
      }
    },
    [course?.id],
  );

  useEffect(() => {
    setItems(null);
    sync();
  }, [sync]);

  const outline = useMemo(() => (items && course ? buildOutline(items, course) : null), [items, course]);

  // Guarda o resumo (nº de aulas/arquivos) para os cartões da biblioteca.
  useEffect(() => {
    if (!outline || !course) return;
    const stats = { lessons: outline.lessons.length, files: outline.files.length };
    if (course.stats?.lessons !== stats.lessons || course.stats?.files !== stats.files)
      updateCourse(course.id, { stats });
  }, [outline, course, updateCourse]);

  return { items, outline, progress, error, syncing, sync };
}

const avatarMem = new Map<string, string | null>();

export function useAvatar(course: Course | undefined) {
  const [src, setSrc] = useState<string | null>(course ? (avatarMem.get(course.id) ?? null) : null);
  useEffect(() => {
    if (!course) return;
    let alive = true;
    (async () => {
      if (avatarMem.has(course.id)) return setSrc(avatarMem.get(course.id)!);
      let url = (await get(avatarKey(course.id))) as string | null | undefined;
      if (url === undefined) {
        try {
          url = await (await telegram()).fetchAvatar(course);
          await set(avatarKey(course.id), url);
        } catch {
          url = null; // tenta de novo na próxima visita
        }
      }
      avatarMem.set(course.id, url);
      if (alive) setSrc(url);
    })();
    return () => {
      alive = false;
    };
  }, [course?.id]);
  return src;
}
