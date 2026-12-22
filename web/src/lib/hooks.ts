import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { parseKeys } from './compare';
import { loadIndex, type Resort } from './data';
import type { Units } from './units';

const UNITS_KEY = 'skia.units';
const UNITS_EVENT = 'skia:units';
let chosen: Units | undefined; // keeps the switch working if storage is blocked

function readUnits(): Units {
  if (chosen) return chosen;
  try {
    return localStorage.getItem(UNITS_KEY) === 'imperial' ? 'imperial' : 'metric';
  } catch {
    return 'metric';
  }
}

function subscribeUnits(onChange: () => void) {
  window.addEventListener(UNITS_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(UNITS_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useUnits(): [Units, (units: Units) => void] {
  const units = useSyncExternalStore(subscribeUnits, readUnits, () => 'metric' as const);
  const setUnits = useCallback((next: Units) => {
    chosen = next;
    try {
      localStorage.setItem(UNITS_KEY, next);
    } catch {
      chosen = next;
    }
    window.dispatchEvent(new Event(UNITS_EVENT));
  }, []);
  return [units, setUnits];
}

export function useIndex(enabled = true) {
  const [resorts, setResorts] = useState<Resort[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    setFailed(false);
    loadIndex().then(setResorts, () => setFailed(true));
  }, [enabled]);
  return { resorts, failed };
}

/**
 * Filters kept in the URL. Only for components rendered in the browser alone
 * (client:only), because the first render reads the address.
 */
export function useUrlState() {
  const [params, setParams] = useState(() => new URLSearchParams(window.location.search));
  const update = useCallback((changes: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    const query = next.toString();
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
    setParams(next);
  }, []);
  return [params, update] as const;
}

const COMPARE_KEY = 'skia.compare';
const COMPARE_EVENT = 'skia:compare';
let compared: string | undefined;

function readCompared(): string {
  if (compared !== undefined) return compared;
  try {
    return localStorage.getItem(COMPARE_KEY) ?? '';
  } catch {
    return '';
  }
}

function subscribeCompared(onChange: () => void) {
  const onStorage = () => {
    compared = undefined; // changed in another tab
    onChange();
  };
  window.addEventListener(COMPARE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(COMPARE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** The resorts being compared, kept in the browser. */
export function useCompare(): [string[], (keys: string[]) => void] {
  const stored = useSyncExternalStore(subscribeCompared, readCompared, () => '');
  const keys = useMemo(() => parseKeys(stored), [stored]);
  const setKeys = useCallback((next: string[]) => {
    compared = parseKeys(next.join(',')).join(',');
    try {
      localStorage.setItem(COMPARE_KEY, compared);
    } catch {
      // Storage is blocked: the list lasts as long as the page.
    }
    window.dispatchEvent(new Event(COMPARE_EVENT));
  }, []);
  return [keys, setKeys];
}
