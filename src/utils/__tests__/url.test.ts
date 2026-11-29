import { describe, it, expect } from 'vitest';
import { sanitizeUrl } from '../url';

describe('sanitizeUrl', () => {
  it('allows valid http and https URLs', () => {
    expect(sanitizeUrl('https://google.com')).toBe('https://google.com/');
    expect(sanitizeUrl('http://example.com/path?a=1#b')).toBe('http://example.com/path?a=1#b');
    expect(sanitizeUrl('  https://github.com/formehranp/karam  ')).toBe(
      'https://github.com/formehranp/karam'
    );
  });

  it('rejects javascript:, data:, vbscript:, file:, and obfuscated schemes', () => {
    expect(sanitizeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeUrl('javascript:alert(1)', true)).toBeNull();
    expect(sanitizeUrl('  java\tscript:alert(1) ', true)).toBeNull();
    expect(sanitizeUrl('JAVASCRIPT:void(0)', true)).toBeNull();
    expect(sanitizeUrl('data:text/html,<script>alert(1)</script>', true)).toBeNull();
    expect(sanitizeUrl('vbscript:msgbox(1)', true)).toBeNull();
    expect(sanitizeUrl('file:///etc/passwd', true)).toBeNull();
    expect(sanitizeUrl('//evil.example/phish', true)).toBeNull();
  });

  it('handles implicit https only when explicitly permitted', () => {
    expect(sanitizeUrl('google.com')).toBeNull();
    expect(sanitizeUrl('google.com', true)).toBe('https://google.com/');
    expect(sanitizeUrl('localhost:5173', true)).toBe('https://localhost:5173/');
    expect(sanitizeUrl('not-a-domain', true)).toBeNull();
    expect(sanitizeUrl('')).toBeNull();
    expect(sanitizeUrl(null)).toBeNull();
  });
});
