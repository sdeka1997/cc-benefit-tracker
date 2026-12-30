import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { SetStateAction } from 'react';

export function useLocalStorage<T>(key: string, initialValue: T, validate?: (value: unknown) => void) {
  const [loaded] = useState(() => {
    try {
      const item = window.localStorage.getItem(key);
      const value = item ? JSON.parse(item) as T : initialValue;
      validate?.(value);
      return { value, error: '' };
    } catch {
      // Leave the original bytes untouched. Never replace a failed read with []
      // merely because the component mounted.
      return { value: initialValue, error: 'The saved device wallet could not be read. Its original data is retained; restore the cloud copy before editing.' };
    }
  });
  const [storedValue, setValue] = useState<T>(loaded.value);
  const [storageError, setStorageError] = useState(loaded.error);
  const current = useRef(storedValue);
  useLayoutEffect(() => { current.current = storedValue; }, [storedValue]);
  const setStoredValue = useCallback((action: SetStateAction<T>) => {
    const next = typeof action === 'function' ? (action as (previous: T) => T)(current.current) : action;
    validate?.(next);
    if (loaded.error) {
      const original = window.localStorage.getItem(key);
      const recoveryKey = `${key}:unreadable-recovery`;
      if (original && !window.localStorage.getItem(recoveryKey)) {
        window.localStorage.setItem(recoveryKey, original);
        if (window.localStorage.getItem(recoveryKey) !== original) throw new Error('Could not preserve the unreadable device copy.');
      }
    }
    // Persist before reporting success; a quota/permission error must reach the
    // invoking form instead of silently discarding its edit on refresh.
    window.localStorage.setItem(key, JSON.stringify(next));
    current.current = next;
    setValue(next);
    setStorageError('');
  }, [key, loaded.error, validate]);
  return [storedValue, setStoredValue, storageError] as const;
}
