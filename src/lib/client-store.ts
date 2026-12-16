"use client";

import { useCallback, useEffect, useState } from "react";

const FAV_KEY = "gi-favorites";
const CMP_KEY = "gi-compare";
const MAX_COMPARE = 4;
const EVENT = "gi-store-change";

interface StoreState {
  favorites: string[];
  compare: string[];
}

function readList(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeList(key: string, arr: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    /* ignore quota */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useFavorites() {
  const [list, setList] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setList(readList(FAV_KEY));
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const has = useCallback((slug: string) => list.includes(slug), [list]);
  const toggle = useCallback((slug: string) => {
    const cur = readList(FAV_KEY);
    const next = cur.includes(slug) ? cur.filter((s) => s !== slug) : [...cur, slug];
    writeList(FAV_KEY, next);
  }, []);
  const remove = useCallback((slug: string) => {
    writeList(FAV_KEY, readList(FAV_KEY).filter((s) => s !== slug));
  }, []);
  const clear = useCallback(() => writeList(FAV_KEY, []), []);
  return { favorites: list, has, toggle, remove, clear };
}

export function useCompare() {
  const [list, setList] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setList(readList(CMP_KEY));
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const has = useCallback((slug: string) => list.includes(slug), [list]);
  const toggle = useCallback((slug: string) => {
    const cur = readList(CMP_KEY);
    if (cur.includes(slug)) {
      writeList(CMP_KEY, cur.filter((s) => s !== slug));
      return true;
    }
    if (cur.length >= MAX_COMPARE) return false;
    writeList(CMP_KEY, [...cur, slug]);
    return true;
  }, []);
  const remove = useCallback((slug: string) => writeList(CMP_KEY, readList(CMP_KEY).filter((s) => s !== slug)), []);
  const clear = useCallback(() => writeList(CMP_KEY, []), []);
  const add = useCallback((slug: string) => {
    const cur = readList(CMP_KEY);
    if (cur.includes(slug)) return true;
    if (cur.length >= MAX_COMPARE) return false;
    writeList(CMP_KEY, [...cur, slug]);
    return true;
  }, []);
  return { compare: list, has, toggle, remove, clear, add, max: MAX_COMPARE };
}

/** Fetch JSON với cache phía client đơn giản */
export function useApi<T>(url: string, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(url)
      .then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => ({}));
          throw new Error(body.error || `HTTP ${r.status}`);
        }
        return r.json();
      })
      .then((j) => {
        if (!cancelled) {
          setData(j as T);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(String(e.message || e));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, tick, ...deps]);

  return { data, loading, error, reload: () => setTick((t) => t + 1) };
}
