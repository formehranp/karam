import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Palette,
  Clock,
  Download,
  Upload,
  Bookmark,
  Check,
  AlertCircle,
  CloudSun,
} from 'lucide-react';
import {
  UserSettings,
  ColorTheme,
  ThemeMode,
  Task,
  TaskPriority,
  TaskCategory,
  TaskRecurrence,
  QuickLink,
} from '../types';
import { IRAN_CITIES } from '../utils/weather';
import { sanitizeUrl } from '../utils/url';
import { formatJalaliDateISO, getTodayJalali } from '../utils/jalali';
import { M3Select } from './M3Select';

const MAX_IMPORT_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const VALID_THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];
const VALID_COLOR_THEMES: readonly ColorTheme[] = [
  'blue',
  'emerald',
  'purple',
  'amber',
  'slate',
  'rose',
  'teal',
  'indigo',
  'coral',
];
const VALID_PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high'];
const VALID_CATEGORIES: readonly TaskCategory[] = ['work', 'personal', 'learning', 'shopping', 'other'];
const VALID_RECURRENCES: readonly TaskRecurrence[] = ['none', 'daily', 'weekly', 'monthly'];
const VALID_CITY_IDS = new Set(IRAN_CITIES.map((c) => c.id));

function sanitizeImportedTasks(rawTasks: unknown[]): Task[] {
  const fallbackDate = formatJalaliDateISO(getTodayJalali());
  const sanitized: Task[] = [];

  rawTasks.forEach((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const raw = item as Record<string, unknown>;

    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 500) : '';
    if (!title) return;

    const id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 128)
        : `task-${Date.now()}-${idx}`;

    const description =
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 2000)
        : undefined;

    const dueDate =
      typeof raw.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dueDate.trim())
        ? raw.dueDate.trim()
        : fallbackDate;

    const reminderTime =
      typeof raw.reminderTime === 'string' &&
      /^([01]\d|2[0-3]):([0-5]\d)$/.test(raw.reminderTime.trim())
        ? raw.reminderTime.trim()
        : undefined;

    const priority: TaskPriority =
      typeof raw.priority === 'string' &&
      VALID_PRIORITIES.includes(raw.priority as TaskPriority)
        ? (raw.priority as TaskPriority)
        : 'medium';

    const category: TaskCategory =
      typeof raw.category === 'string' &&
      VALID_CATEGORIES.includes(raw.category as TaskCategory)
        ? (raw.category as TaskCategory)
        : 'other';

    const recurrence: TaskRecurrence | undefined =
      typeof raw.recurrence === 'string' &&
      VALID_RECURRENCES.includes(raw.recurrence as TaskRecurrence) &&
      raw.recurrence !== 'none'
        ? (raw.recurrence as TaskRecurrence)
        : undefined;

    const habitSeriesId =
      recurrence && typeof raw.habitSeriesId === 'string' && raw.habitSeriesId.trim()
        ? raw.habitSeriesId.trim().slice(0, 128)
        : undefined;

    const completed = typeof raw.completed === 'boolean' ? raw.completed : false;
    const createdAt =
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) && raw.createdAt > 0
        ? raw.createdAt
        : Date.now();

    sanitized.push({
      id,
      title,
      ...(description ? { description } : {}),
      dueDate,
      ...(reminderTime ? { reminderTime } : {}),
      priority,
      category,
      ...(recurrence ? { recurrence } : {}),
      ...(habitSeriesId ? { habitSeriesId } : {}),
      completed,
      createdAt,
    });
  });

  return sanitized;
}

function sanitizeImportedSettings(rawSettings: unknown): Partial<UserSettings> {
  if (!rawSettings || typeof rawSettings !== 'object' || Array.isArray(rawSettings)) {
    return {};
  }

  const raw = rawSettings as Record<string, unknown>;
  const cleaned: Partial<UserSettings> = {};

  if (typeof raw.themeMode === 'string' && VALID_THEME_MODES.includes(raw.themeMode as ThemeMode)) {
    cleaned.themeMode = raw.themeMode as ThemeMode;
  }

  if (
    typeof raw.colorTheme === 'string' &&
    VALID_COLOR_THEMES.includes(raw.colorTheme as ColorTheme)
  ) {
    cleaned.colorTheme = raw.colorTheme as ColorTheme;
  }

  if (typeof raw.clockFormat24 === 'boolean') {
    cleaned.clockFormat24 = raw.clockFormat24;
  }

  if (typeof raw.showSeconds === 'boolean') {
    cleaned.showSeconds = raw.showSeconds;
  }

  if (typeof raw.showQuickLinks === 'boolean') {
    cleaned.showQuickLinks = raw.showQuickLinks;
  }

  if (typeof raw.userName === 'string') {
    cleaned.userName = raw.userName.trim().slice(0, 60);
  }

  if (typeof raw.city === 'string' && VALID_CITY_IDS.has(raw.city)) {
    cleaned.city = raw.city;
  }

  if (typeof raw.showWeather === 'boolean') {
    cleaned.showWeather = raw.showWeather;
  }

  if (Array.isArray(raw.quickLinks)) {
    const safeLinks: QuickLink[] = [];
    raw.quickLinks.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
      const linkObj = entry as Record<string, unknown>;
      const title = typeof linkObj.title === 'string' ? linkObj.title.trim().slice(0, 100) : '';
      const safeUrl = sanitizeUrl(linkObj.url);
      if (!title || !safeUrl) return;

      const id =
        typeof linkObj.id === 'string' && linkObj.id.trim()
          ? linkObj.id.trim().slice(0, 128)
          : `link-${Date.now()}-${idx}`;

      const iconName =
        typeof linkObj.iconName === 'string' && linkObj.iconName.trim()
          ? linkObj.iconName.trim().slice(0, 60)
          : undefined;

      safeLinks.push({
        id,
        title,
        url: safeUrl,
        ...(iconName ? { iconName } : {}),
      });
    });
    cleaned.quickLinks = safeLinks;
  }

  return cleaned;
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: UserSettings;
  onUpdateSettings: (updates: Partial<UserSettings>) => void;
  tasks: Task[];
  onImportAll: (data: { tasks: Task[]; settings: Partial<UserSettings> }) => void;
}

const COLOR_THEMES: { id: ColorTheme; label: string; previewClass: string }[] = [
  { id: 'blue', label: 'آبی گوگل', previewClass: 'bg-[#1a73e8]' },
  { id: 'emerald', label: 'سبز زمردی', previewClass: 'bg-[#0f825a]' },
  { id: 'purple', label: 'بنفش', previewClass: 'bg-[#704fb3]' },
  { id: 'amber', label: 'کهربایی', previewClass: 'bg-[#b26c00]' },
  { id: 'slate', label: 'طوسی مینیمال', previewClass: 'bg-[#475569]' },
  { id: 'rose', label: 'رز مدرن', previewClass: 'bg-[#db2777]' },
  { id: 'teal', label: 'فیروزه‌ای', previewClass: 'bg-[#0d9488]' },
  { id: 'indigo', label: 'نیلی', previewClass: 'bg-[#4f46e5]' },
  { id: 'coral', label: 'مرجانی', previewClass: 'bg-[#e14d2a]' },
];

const CircleCheckbox: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ checked, onChange }) => (
  <span className="relative inline-flex items-center justify-center flex-shrink-0">
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="sr-only peer"
    />
    <span
      aria-hidden="true"
      className={`w-5 h-5 rounded-full flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-m3-primary/40 ${
        checked
          ? 'bg-m3-primary text-m3-on-primary shadow-2xs'
          : 'border-2 border-m3-outline bg-transparent'
      }`}
    >
      {checked && <Check className="w-3 h-3 stroke-[3]" />}
    </span>
  </span>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  tasks,
  onImportAll,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<string>('');
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Export JSON via Blob & ObjectURL
  const handleExport = () => {
    const backupData = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      settings,
      tasks,
    };

    const jsonStr = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.href = url;
    downloadAnchor.download = `karam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    URL.revokeObjectURL(url);
  };

  // Import JSON with 5MB limit and strict schema validation & sanitization
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_IMPORT_SIZE_BYTES) {
      setImportStatus('حجم فایل پشتیبان نباید بیشتر از ۵ مگابایت باشد.');
      setIsError(true);
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result;
        if (typeof text !== 'string' || text.length > MAX_IMPORT_SIZE_BYTES) {
          throw new Error('اندازه یا محتوای فایل نامعتبر است.');
        }

        const parsed: unknown = JSON.parse(text);
        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          Array.isArray((parsed as Record<string, unknown>).tasks)
        ) {
          const parsedRecord = parsed as Record<string, unknown>;
          const safeTasks = sanitizeImportedTasks(parsedRecord.tasks as unknown[]);
          const safeSettings = sanitizeImportedSettings(parsedRecord.settings);

          onImportAll({
            tasks: safeTasks,
            settings: safeSettings,
          });
          setImportStatus('پشتیبان با موفقیت اعتبارسنجی و بازیابی شد.');
          setIsError(false);
        } else {
          throw new Error('ساختار فایل پشتیبان معتبر نیست.');
        }
      } catch (err) {
        console.error('Import error:', err);
        setImportStatus('خطا در خواندن یا اعتبارسنجی فایل پشتیبان!');
        setIsError(true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-m3-surface-container rounded-3xl border border-m3-outline-variant/30 shadow-m3-3 overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-m3-outline-variant/20">
          <h3 id="settings-modal-title" className="text-lg font-bold text-m3-on-surface flex items-center gap-2">
            <Palette className="w-5 h-5 text-m3-primary" />
            <span>تنظیمات و شخصی‌سازی</span>
          </h3>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-m3-on-surface-variant hover:bg-m3-surface-container-highest transition-colors"
            title="بستن"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 text-sm text-m3-on-surface">
          {importStatus && (
            <div
              role="status"
              className={`p-3 rounded-2xl flex items-center gap-2 text-xs font-semibold ${
                isError
                  ? 'bg-m3-error-container text-m3-on-error-container'
                  : 'bg-m3-primary-container text-m3-on-primary-container'
              }`}
            >
              {isError ? <AlertCircle className="w-4 h-4" /> : <Check className="w-4 h-4" />}
              <span>{importStatus}</span>
            </div>
          )}

          {/* Theme Mode Section */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-m3-on-surface-variant">
              حالت روشنایی (Light / Dark)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'روشن' },
                  { id: 'dark', label: 'تاریک' },
                  { id: 'system', label: 'سیستم' },
                ] as { id: ThemeMode; label: string }[]
              ).map((mode) => {
                const isSelected = settings.themeMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateSettings({ themeMode: mode.id })}
                    className={`py-2 px-3 rounded-2xl border text-xs font-semibold transition-all ${
                      isSelected
                        ? 'bg-m3-primary text-m3-on-primary border-m3-primary shadow-xs'
                        : 'bg-m3-surface-container-lowest border-m3-outline-variant/30 text-m3-on-surface-variant hover:bg-m3-surface-container-high'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Material You Color Themes */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-m3-on-surface-variant">
              پالت رنگی
            </label>
            <div className="flex items-center flex-wrap gap-3 pt-0.5">
              {COLOR_THEMES.map((theme) => {
                const isSelected = settings.colorTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onUpdateSettings({ colorTheme: theme.id })}
                    title={theme.label}
                    aria-label={theme.label}
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-white transition-all shadow-xs ${theme.previewClass} ${
                      isSelected
                        ? 'ring-2 ring-m3-primary ring-offset-2 ring-offset-m3-surface-container scale-105'
                        : 'hover:scale-110 opacity-90 hover:opacity-100'
                    }`}
                  >
                    {isSelected && <Check className="w-4 h-4 stroke-[3]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clock Options */}
          <div className="space-y-3 pt-2 border-t border-m3-outline-variant/20">
            <div className="flex items-center gap-2 text-xs font-bold text-m3-on-surface-variant">
              <Clock className="w-4 h-4 text-m3-primary" />
              <span>تنظیمات ساعت زنده</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between p-3 rounded-2xl bg-m3-surface-container-lowest border border-m3-outline-variant/30 cursor-pointer">
                <span className="text-xs font-medium">فرمت ۲۴ ساعته</span>
                <CircleCheckbox
                  checked={settings.clockFormat24}
                  onChange={(checked) => onUpdateSettings({ clockFormat24: checked })}
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-2xl bg-m3-surface-container-lowest border border-m3-outline-variant/30 cursor-pointer">
                <span className="text-xs font-medium">نمایش ثانیه</span>
                <CircleCheckbox
                  checked={settings.showSeconds}
                  onChange={(checked) => onUpdateSettings({ showSeconds: checked })}
                />
              </label>
            </div>
          </div>

          {/* Quick Links Toggle */}
          <div className="pt-2 border-t border-m3-outline-variant/20">
            <label className="flex items-center justify-between p-3 rounded-2xl bg-m3-surface-container-lowest border border-m3-outline-variant/30 cursor-pointer">
              <span className="text-xs font-medium flex items-center gap-2">
                <Bookmark className="w-3.5 h-3.5 text-m3-primary" />
                <span>نمایش نوار دسترسی سریع به سایت‌ها (Quick Links)</span>
              </span>
              <CircleCheckbox
                checked={settings.showQuickLinks}
                onChange={(checked) => onUpdateSettings({ showQuickLinks: checked })}
              />
            </label>
          </div>

          {/* Weather & City Selection */}
          <div className="space-y-3 pt-2 border-t border-m3-outline-variant/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-m3-on-surface-variant">
                <CloudSun className="w-4 h-4 text-m3-primary" />
                <span>آب و هوا و شهر انتخابی</span>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <span className="text-xs text-m3-on-surface-variant">نمایش دما در هدر</span>
                <CircleCheckbox
                  checked={settings.showWeather !== false}
                  onChange={(checked) => onUpdateSettings({ showWeather: checked })}
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-m3-on-surface-variant">
                انتخاب شهر برای وضعیت آب و هوا
              </label>
              <M3Select
                variant="field"
                value={settings.city || 'tehran'}
                onChange={(val) => onUpdateSettings({ city: val })}
                ariaLabel="انتخاب شهر برای وضعیت آب و هوا"
                options={IRAN_CITIES.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
          </div>

          {/* Backup & Restore (JSON Export / Import) */}
          <div className="space-y-3 pt-2 border-t border-m3-outline-variant/20">
            <label className="block text-xs font-bold text-m3-on-surface-variant">
              پشتیبان‌گیری و بازیابی اطلاعات
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-m3-surface-container-highest hover:bg-m3-outline-variant/40 text-xs font-semibold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>خروجی JSON</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-m3-surface-container-highest hover:bg-m3-outline-variant/40 text-xs font-semibold transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>بازیابی JSON</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-m3-outline-variant/20 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-m3-primary text-m3-on-primary font-semibold text-xs hover:opacity-90 active:scale-95 transition-all shadow-sm"
          >
            بستن و ذخیره
          </button>
        </div>
      </div>
    </div>
  );
};
