import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type AuthUser = User;
export type AuthSession = Session;

const isChromeIdentityAvailable = (): boolean =>
  typeof chrome !== 'undefined' &&
  Boolean(chrome.identity) &&
  typeof chrome.identity.launchWebAuthFlow === 'function' &&
  typeof chrome.identity.getRedirectURL === 'function';

function launchExtensionWebAuthFlow(url: string): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url, interactive: true }, (redirectUrl) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message || 'Authentication cancelled'));
        return;
      }
      resolve(redirectUrl);
    });
  });
}

/**
 * Signs in with Google using PKCE.
 * - In Chrome Extension: uses `chrome.identity.launchWebAuthFlow` + `exchangeCodeForSession`.
 * - In Web (Cloudflare / localhost): uses `supabase.auth.signInWithOAuth` redirect flow.
 */
export async function signInWithGoogle(): Promise<{
  session: Session | null;
  error: Error | null;
}> {
  if (!supabase) {
    return {
      session: null,
      error: new Error('تنظیمات Supabase انجام نشده است. برنامه در حالت مهمان فعال است.'),
    };
  }

  try {
    if (isChromeIdentityAvailable()) {
      const redirectTo = chrome.identity.getRedirectURL();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data?.url) throw new Error('آدرس احراز هویت دریافت نشد.');

      const callbackUrl = await launchExtensionWebAuthFlow(data.url);
      if (!callbackUrl) {
        throw new Error('فرآیند ورود با گوگل تکمیل نشد.');
      }

      const parsed = new URL(callbackUrl);
      const authError = parsed.searchParams.get('error_description') || parsed.searchParams.get('error');
      if (authError) {
        throw new Error(authError);
      }

      const code = parsed.searchParams.get('code');
      if (!code) {
        throw new Error('کد احراز هویت (PKCE) در پاسخ یافت نشد.');
      }

      const { data: exchanged, error: exchangeError } =
        await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw exchangeError;

      return { session: exchanged.session, error: null };
    }

    // Web environment (localhost / Cloudflare Pages)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) throw error;
    return { session: null, error: null };
  } catch (err) {
    return {
      session: null,
      error: err instanceof Error ? err : new Error('خطا در ورود با گوگل'),
    };
  }
}

export async function signOut(): Promise<{ error: Error | null }> {
  if (!supabase) return { error: null };
  try {
    const { error } = await supabase.auth.signOut();
    return { error: error ? new Error(error.message) : null };
  } catch (err) {
    return { error: err instanceof Error ? err : new Error('خطا در خروج از حساب') };
  }
}

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return null;
    return data.session;
  } catch {
    return null;
  }
}

export function onAuthStateChange(
  callback: (session: Session | null) => void
): () => void {
  if (!supabase) return () => {};
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return () => subscription.unsubscribe();
}
