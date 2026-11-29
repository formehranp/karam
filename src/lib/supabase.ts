import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const isChromeStorageAvailable = (): boolean =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);

/**
 * Storage adapter compatible with both Chrome Extension (`chrome.storage.local`)
 * and Web (`window.localStorage`).
 */
const dualStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (isChromeStorageAvailable()) {
      return new Promise((resolve) => {
        try {
          chrome.storage.local.get([key], (result) => {
            if (chrome.runtime.lastError) {
              resolve(null);
              return;
            }
            const val = result[key];
            resolve(typeof val === 'string' ? val : null);
          });
        } catch {
          resolve(null);
        }
      });
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (isChromeStorageAvailable()) {
      return new Promise((resolve) => {
        try {
          chrome.storage.local.set({ [key]: value }, () => resolve());
        } catch {
          resolve();
        }
      });
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore quota errors
    }
  },
  removeItem: async (key: string): Promise<void> => {
    if (isChromeStorageAvailable()) {
      return new Promise((resolve) => {
        try {
          chrome.storage.local.remove([key], () => resolve());
        } catch {
          resolve();
        }
      });
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  },
};

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http')
);

/**
 * Supabase client using PKCE flow and dual extension/web storage.
 * Remains null when environment variables are absent so Guest/Offline mode never crashes.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        flowType: 'pkce',
        storage: dualStorageAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: !isChromeStorageAvailable(),
      },
    })
  : null;
