/**
 * Sanitizes a URL string, allowing only http: and https: protocols.
 * Rejects javascript:, data:, vbscript:, file:, protocol-relative (//),
 * and malformed URLs by returning null.
 *
 * @param rawUrl - Input URL string
 * @param allowImplicitHttps - When true (e.g. user form input), prepends https:// if no scheme is present
 */
export function sanitizeUrl(rawUrl: unknown, allowImplicitHttps = false): string | null {
  if (typeof rawUrl !== 'string') return null;

  // Strip ASCII control characters (e.g. \t, \n, \r, \0) that browsers ignore inside URL schemes
  const cleaned = rawUrl.trim().replace(/[\u0000-\u001F\u007F]/g, '');
  if (!cleaned) return null;

  // Check if input already specifies a scheme (excluding localhost:port when implicit https is allowed)
  const hasExplicitScheme =
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned) &&
    !(allowImplicitHttps && /^localhost:\d+/i.test(cleaned));

  let candidate = cleaned;
  if (!hasExplicitScheme) {
    if (!allowImplicitHttps || cleaned.startsWith('//')) {
      return null;
    }
    candidate = `https://${cleaned}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    if (!hasExplicitScheme && !parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}
