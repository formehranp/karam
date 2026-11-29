import { useState, useEffect, useCallback, useRef } from 'react';

const isChromeStorageAvailable = (): boolean => {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage) &&
    Boolean(chrome.storage.local)
  );
};

function mergeWithInitial<T>(incoming: unknown, initial: T): T {
  if (
    typeof initial === 'object' &&
    initial !== null &&
    !Array.isArray(initial) &&
    typeof incoming === 'object' &&
    incoming !== null &&
    !Array.isArray(incoming)
  ) {
    return { ...initial, ...(incoming as Partial<T>) };
  }
  return (incoming !== undefined ? incoming : initial) as T;
}

export function useChromeStorage<T>(
  key: string,
  initialValue: T
): [T, (valOrUpdater: T | ((prev: T) => T)) => void, boolean] {
  const initialValueRef = useRef<T>(initialValue);
  initialValueRef.current = initialValue;

  const [value, setValue] = useState<T>(() => {
    if (!isChromeStorageAvailable()) {
      try {
        const item = window.localStorage.getItem(key);
        if (item) {
          const parsed = JSON.parse(item);
          return mergeWithInitial(parsed, initialValue);
        }
        return initialValue;
      } catch (e) {
        console.warn(`Error reading localStorage key "${key}":`, e);
        return initialValue;
      }
    }
    return initialValue;
  });

  const [isLoaded, setIsLoaded] = useState<boolean>(!isChromeStorageAvailable());
  const valueRef = useRef<T>(value);
  valueRef.current = value;

  useEffect(() => {
    let isMounted = true;

    if (isChromeStorageAvailable()) {
      chrome.storage.local.get([key], (result) => {
        if (!isMounted) return;
        if (!chrome.runtime.lastError && result[key] !== undefined) {
          const merged = mergeWithInitial(result[key], initialValueRef.current);
          valueRef.current = merged;
          setValue(merged);
        }
        setIsLoaded(true);
      });

      // React to external updates in chrome.storage and merge objects with initialValue
      const handleStorageChanged = (
        changes: { [key: string]: chrome.storage.StorageChange },
        areaName: string
      ) => {
        if (areaName === 'local' && changes[key]) {
          const merged = mergeWithInitial(changes[key].newValue, initialValueRef.current);
          valueRef.current = merged;
          setValue(merged);
        }
      };

      chrome.storage.onChanged.addListener(handleStorageChanged);
      return () => {
        isMounted = false;
        chrome.storage.onChanged.removeListener(handleStorageChanged);
      };
    } else {
      // Fallback: React to localStorage events across browser tabs
      const handleStorage = (event: StorageEvent) => {
        if (event.key === key && event.newValue !== null) {
          try {
            const parsed = JSON.parse(event.newValue);
            const merged = mergeWithInitial(parsed, initialValueRef.current);
            valueRef.current = merged;
            setValue(merged);
          } catch (e) {
            console.error('Failed to parse storage event value', e);
          }
        }
      };

      window.addEventListener('storage', handleStorage);
      return () => {
        isMounted = false;
        window.removeEventListener('storage', handleStorage);
      };
    }
  }, [key]);

  // Pure setter: computes next value from valueRef before calling setValue and persisting to storage
  const updateValue = useCallback(
    (valOrUpdater: T | ((prev: T) => T)) => {
      const currentVal = valueRef.current;
      const resolvedValue =
        typeof valOrUpdater === 'function'
          ? (valOrUpdater as (prev: T) => T)(currentVal)
          : valOrUpdater;

      valueRef.current = resolvedValue;
      setValue(resolvedValue);

      if (isChromeStorageAvailable()) {
        chrome.storage.local.set({ [key]: resolvedValue }, () => {
          if (chrome.runtime.lastError) {
            console.error(`chrome.storage.local.set error for ${key}:`, chrome.runtime.lastError);
          }
        });
      } else {
        try {
          window.localStorage.setItem(key, JSON.stringify(resolvedValue));
        } catch (e) {
          console.error(`localStorage.setItem error for ${key}:`, e);
        }
      }
    },
    [key]
  );

  return [value, updateValue, isLoaded];
}
