import { describe, it, expect } from 'vitest';
import {
  gregorianToJalali,
  jalaliToGregorian,
  isLeapJalaliYear,
  getDaysInJalaliMonth,
  toPersianDigits,
  toEnglishDigits,
  formatJalaliDateISO,
  parseJalaliDateString,
} from '../jalali';

describe('jalali utilities', () => {
  it('converts Gregorian dates to Jalali accurately', () => {
    expect(gregorianToJalali(2024, 3, 20)).toEqual({ year: 1403, month: 1, day: 1 });
    expect(gregorianToJalali(2025, 3, 20)).toEqual({ year: 1403, month: 12, day: 30 });
    expect(gregorianToJalali(2025, 3, 21)).toEqual({ year: 1404, month: 1, day: 1 });
    expect(gregorianToJalali(2026, 11, 24)).toEqual({ year: 1405, month: 9, day: 3 });
  });

  it('converts Jalali dates back to Gregorian accurately', () => {
    expect(jalaliToGregorian(1403, 1, 1)).toEqual({ year: 2024, month: 3, day: 20 });
    expect(jalaliToGregorian(1403, 12, 30)).toEqual({ year: 2025, month: 3, day: 20 });
    expect(jalaliToGregorian(1404, 1, 1)).toEqual({ year: 2025, month: 3, day: 21 });
    expect(jalaliToGregorian(1405, 9, 3)).toEqual({ year: 2026, month: 11, day: 24 });
  });

  it('correctly identifies Jalali leap years and month lengths', () => {
    expect(isLeapJalaliYear(1403)).toBe(true);
    expect(isLeapJalaliYear(1404)).toBe(false);
    expect(isLeapJalaliYear(1399)).toBe(true);

    expect(getDaysInJalaliMonth(1403, 12)).toBe(30);
    expect(getDaysInJalaliMonth(1404, 12)).toBe(29);
    expect(getDaysInJalaliMonth(1405, 1)).toBe(31);
    expect(getDaysInJalaliMonth(1405, 7)).toBe(30);
  });

  it('converts digits between Persian and English correctly', () => {
    expect(toPersianDigits('1405/09/03 - 10:25')).toBe('۱۴۰۵/۰۹/۰۳ - ۱۰:۲۵');
    expect(toPersianDigits(0)).toBe('۰');
    expect(toEnglishDigits('۱۴۰۵-۰۹-۰۳')).toBe('1405-09-03');
    expect(toEnglishDigits('٠١٢٣')).toBe('0123');
  });

  it('formats and parses Jalali ISO strings', () => {
    expect(formatJalaliDateISO({ year: 1405, month: 9, day: 3 })).toBe('1405-09-03');
    expect(parseJalaliDateString('۱۴۰۵/۰۹/۰۳')).toEqual({ year: 1405, month: 9, day: 3 });
  });
});
