import { CategoryItem } from '../types';

export const MAX_CATEGORIES = 5;

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 'work', label: 'کاری', color: '#1a73e8' },
  { id: 'personal', label: 'شخصی', color: '#0f825a' },
];

export const CATEGORY_COLOR_PRESETS: string[] = [
  '#1a73e8',
  '#0f825a',
  '#704fb3',
  '#b26c00',
  '#db2777',
  '#0d9488',
  '#e14d2a',
  '#475569',
];

const LEGACY_CATEGORY_FALLBACKS: Record<string, CategoryItem> = {
  work: { id: 'work', label: 'کاری', color: '#1a73e8' },
  personal: { id: 'personal', label: 'شخصی', color: '#0f825a' },
  learning: { id: 'learning', label: 'یادگیری', color: '#704fb3' },
  shopping: { id: 'shopping', label: 'خرید', color: '#b26c00' },
  other: { id: 'other', label: 'متفرقه', color: '#64748b' },
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(color: unknown): color is string {
  return typeof color === 'string' && HEX_COLOR_RE.test(color.trim());
}

export function resolveCategory(
  categoryId: string,
  categories: CategoryItem[] = DEFAULT_CATEGORIES
): CategoryItem {
  const found = categories.find((c) => c.id === categoryId);
  if (found) return found;
  if (LEGACY_CATEGORY_FALLBACKS[categoryId]) {
    return LEGACY_CATEGORY_FALLBACKS[categoryId];
  }
  return { id: categoryId, label: 'سایر', color: '#64748b' };
}

export function normalizeCategories(raw: unknown): CategoryItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;

  const seenIds = new Set<string>();
  const cleaned: CategoryItem[] = [];

  for (const item of raw) {
    if (cleaned.length >= MAX_CATEGORIES) break;
    if (!item || typeof item !== 'object') continue;

    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 60) : '';
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 30) : '';
    const color = isValidHexColor(obj.color) ? obj.color.trim() : '#1a73e8';

    if (!id || !label || seenIds.has(id)) continue;
    seenIds.add(id);
    cleaned.push({ id, label, color });
  }

  return cleaned.length > 0 ? cleaned : undefined;
}
