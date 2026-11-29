import {
  toPersianDigits,
  gregorianToJalali,
  getJalaliDayOfWeek,
  PERSIAN_WEEK_DAYS,
  JALALI_MONTH_NAMES,
} from './jalali';

export interface CityCoordinates {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface DailyForecastItem {
  dateISO: string;
  dayLabel: string;
  dateShortFa: string;
  tempMax: number;
  tempMin: number;
  tempMaxFa: string;
  tempMinFa: string;
  weatherCode: number;
}

export interface WeatherData {
  temperature: number;
  temperatureFa: string;
  weatherCode: number;
  category: 'cold' | 'moderate' | 'hot';
  categoryLabel: string;
  cityName: string;
  humidity?: number;
  forecast?: DailyForecastItem[];
  updatedAt: number;
}

export const IRAN_CITIES: CityCoordinates[] = [
  { id: 'tehran', name: 'تهران', lat: 35.6892, lon: 51.3890 },
  { id: 'mashhad', name: 'مشهد', lat: 36.2605, lon: 59.6168 },
  { id: 'isfahan', name: 'اصفهان', lat: 32.6546, lon: 51.6680 },
  { id: 'shiraz', name: 'شیراز', lat: 29.5918, lon: 52.5837 },
  { id: 'tabriz', name: 'تبریز', lat: 38.0962, lon: 46.2738 },
  { id: 'karaj', name: 'کرج', lat: 35.8400, lon: 50.9391 },
  { id: 'ahvaz', name: 'اهواز', lat: 31.3183, lon: 48.6706 },
  { id: 'qom', name: 'قم', lat: 34.6401, lon: 50.8764 },
  { id: 'rasht', name: 'رشت', lat: 37.2809, lon: 49.5924 },
  { id: 'kermanshah', name: 'کرمانشاه', lat: 34.3142, lon: 47.0650 },
  { id: 'urmia', name: 'ارومیه', lat: 37.5527, lon: 45.0761 },
  { id: 'zahedan', name: 'زاهدان', lat: 29.4963, lon: 60.8629 },
  { id: 'yazd', name: 'یزد', lat: 31.8974, lon: 54.3569 },
  { id: 'qazvin', name: 'قزوین', lat: 36.2797, lon: 50.0049 },
  { id: 'zanjan', name: 'زنجان', lat: 36.6736, lon: 48.4787 },
  { id: 'sari', name: 'ساری', lat: 36.5633, lon: 53.0601 },
  { id: 'gorgan', name: 'گرگان', lat: 36.8427, lon: 54.4439 },
  { id: 'khorramabad', name: 'خرم‌آباد', lat: 33.4878, lon: 48.3558 },
  { id: 'sanandaj', name: 'سنندج', lat: 35.3219, lon: 46.9862 },
  { id: 'bushehr', name: 'بوشهر', lat: 28.9220, lon: 50.8331 },
  { id: 'bandar_abbas', name: 'بندرعباس', lat: 27.1832, lon: 56.2666 },
  { id: 'birjand', name: 'بیرجند', lat: 32.8663, lon: 59.2211 },
  { id: 'bojnurd', name: 'بجنورد', lat: 37.4747, lon: 57.3290 },
  { id: 'semnan', name: 'سمنان', lat: 35.5729, lon: 53.3971 },
  { id: 'shahrekord', name: 'شهرکرد', lat: 32.3256, lon: 50.8644 },
  { id: 'yasuj', name: 'یاسوج', lat: 30.6684, lon: 51.5876 },
  { id: 'hamedan', name: 'همدان', lat: 34.7989, lon: 48.5150 },
  { id: 'arak', name: 'اراک', lat: 34.0954, lon: 49.7013 },
  { id: 'ilam', name: 'ایلام', lat: 33.6374, lon: 46.4227 },
  { id: 'ardabil', name: 'اردبیل', lat: 38.2498, lon: 48.2933 },
  { id: 'kerman', name: 'کرمان', lat: 30.2839, lon: 57.0834 },
  { id: 'kish', name: 'کیش', lat: 26.5578, lon: 54.0194 },
  { id: 'qeshm', name: 'قشم', lat: 26.9581, lon: 56.2719 },
];

export function getCityById(id?: string): CityCoordinates {
  const found = IRAN_CITIES.find((c) => c.id === id);
  return found || IRAN_CITIES[0]; // Defaults to Tehran
}

export function classifyTemperature(temp: number): {
  category: 'cold' | 'moderate' | 'hot';
  categoryLabel: string;
} {
  if (temp < 14) {
    return { category: 'cold', categoryLabel: 'سرد' };
  }
  if (temp <= 26) {
    return { category: 'moderate', categoryLabel: 'معتدل' };
  }
  return { category: 'hot', categoryLabel: 'گرم' };
}

const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes cache
const FETCH_TIMEOUT_MS = 5000; // 5 seconds timeout

const isChromeStorageReady = (): boolean =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);

async function readWeatherCache(cacheKey: string): Promise<WeatherData | null> {
  if (isChromeStorageReady()) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([cacheKey], (result) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          const val = result[cacheKey];
          resolve(val && typeof val === 'object' ? (val as WeatherData) : null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  try {
    const raw = window.localStorage.getItem(cacheKey);
    return raw ? (JSON.parse(raw) as WeatherData) : null;
  } catch {
    return null;
  }
}

async function writeWeatherCache(cacheKey: string, data: WeatherData): Promise<void> {
  if (isChromeStorageReady()) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set({ [cacheKey]: data }, () => resolve());
      } catch {
        resolve();
      }
    });
  }

  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(data));
  } catch {
    // Ignore storage quota error
  }
}

/**
 * Fetch current weather from Open-Meteo for a given city ID.
 * Uses a 5s AbortController timeout and caches in chrome.storage.local (with localStorage fallback).
 * Returns null when offline and no cached data exists.
 */
export async function fetchCityWeather(cityId = 'tehran'): Promise<WeatherData | null> {
  const city = getCityById(cityId);
  const cacheKey = `karam_weather_${city.id}`;

  // 1. Try reading fresh cache (require forecast array so older cache refreshes cleanly)
  const cached = await readWeatherCache(cacheKey);
  if (cached && cached.forecast?.length && Date.now() - cached.updatedAt < CACHE_TTL_MS) {
    return cached;
  }

  // 2. Fetch fresh data with 5-second timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=7&timezone=auto`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!res.ok) throw new Error(`Weather fetch failed: ${res.status}`);

    const data = await res.json();
    const tempRaw = data?.current?.temperature_2m;
    if (typeof tempRaw !== 'number' || !Number.isFinite(tempRaw)) {
      throw new Error('Invalid temperature value in weather response');
    }

    const temp = Math.round(tempRaw);
    const humidity = data.current?.relative_humidity_2m;
    const weatherCode = data.current?.weather_code ?? 0;
    const { category, categoryLabel } = classifyTemperature(temp);

    // Parse 7-day daily forecast
    const dailyTimes: unknown[] = Array.isArray(data?.daily?.time) ? data.daily.time : [];
    const dailyMax: unknown[] = Array.isArray(data?.daily?.temperature_2m_max)
      ? data.daily.temperature_2m_max
      : [];
    const dailyMin: unknown[] = Array.isArray(data?.daily?.temperature_2m_min)
      ? data.daily.temperature_2m_min
      : [];
    const dailyCodes: unknown[] = Array.isArray(data?.daily?.weather_code)
      ? data.daily.weather_code
      : [];

    const forecast: DailyForecastItem[] = [];
    for (let i = 0; i < Math.min(dailyTimes.length, 7); i++) {
      const dateISO = typeof dailyTimes[i] === 'string' ? (dailyTimes[i] as string) : '';
      const maxVal = typeof dailyMax[i] === 'number' ? Math.round(dailyMax[i] as number) : temp;
      const minVal = typeof dailyMin[i] === 'number' ? Math.round(dailyMin[i] as number) : temp;
      const codeVal = typeof dailyCodes[i] === 'number' ? (dailyCodes[i] as number) : 0;

      let dayLabel = `روز ${toPersianDigits(i + 1)}`;
      let dateShortFa = '';
      const parts = dateISO.split('-').map((p) => parseInt(p, 10));
      if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
        const jalali = gregorianToJalali(parts[0], parts[1], parts[2]);
        const dow = getJalaliDayOfWeek(jalali.year, jalali.month, jalali.day);
        dayLabel = i === 0 ? 'امروز' : PERSIAN_WEEK_DAYS[dow];
        dateShortFa = `${toPersianDigits(jalali.day)} ${JALALI_MONTH_NAMES[jalali.month - 1]}`;
      }

      forecast.push({
        dateISO,
        dayLabel,
        dateShortFa,
        tempMax: maxVal,
        tempMin: minVal,
        tempMaxFa: toPersianDigits(maxVal),
        tempMinFa: toPersianDigits(minVal),
        weatherCode: codeVal,
      });
    }

    const result: WeatherData = {
      temperature: temp,
      temperatureFa: toPersianDigits(temp),
      weatherCode,
      category,
      categoryLabel,
      cityName: city.name,
      humidity,
      forecast,
      updatedAt: Date.now(),
    };

    await writeWeatherCache(cacheKey, result);
    return result;
  } catch {
    clearTimeout(timeoutId);
    // 3. If offline or timed out, return stale cache if available, otherwise null
    return cached ?? null;
  }
}
