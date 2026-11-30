import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Palette,
  Download,
  Upload,
  Bookmark,
  Check,
  AlertCircle,
  CloudSun,
  Cloud,
  RefreshCw,
  LogOut,
  Tag,
  Plus,
  Trash2,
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
  CategoryItem,
  SyncStatus,
} from '../types';
import { AuthUser } from '../services/auth';
import { isSupabaseConfigured } from '../lib/supabase';
import { IRAN_CITIES } from '../utils/weather';
import { sanitizeUrl } from '../utils/url';
import {
  DEFAULT_CATEGORIES,
  MAX_CATEGORIES,
  CATEGORY_COLOR_PRESETS,
  normalizeCategories,
} from '../utils/categories';
import { formatJalaliDateISO, getTodayJalali, toPersianDigits } from '../utils/jalali';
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
      typeof raw.category === 'string' && raw.category.trim()
        ? raw.category.trim().slice(0, 60)
        : 'work';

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
      updatedAt:
        typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
          ? raw.updatedAt
          : createdAt,
      deletedAt:
        typeof raw.deletedAt === 'number' && Number.isFinite(raw.deletedAt) && raw.deletedAt > 0
          ? raw.deletedAt
          : null,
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

  const normalizedCategories = normalizeCategories(raw.categories);
  if (normalizedCategories) {
    cleaned.categories = normalizedCategories;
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
  user?: AuthUser | null;
  syncStatus?: SyncStatus;
  lastSyncedAt?: number | null;
  isAuthLoading?: boolean;
  authError?: string | null;
  onSignInWithGoogle?: () => void;
  onSyncNow?: () => void;
  onSignOut?: (clearLocalTasks: boolean) => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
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
  user = null,
  syncStatus = 'idle',
  lastSyncedAt = null,
  isAuthLoading = false,
  authError = null,
  onSignInWithGoogle,
  onSyncNow,
  onSignOut,
  canInstallPwa = false,
  onInstallPwa,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<string>('');
  const [isError, setIsError] = useState(false);
  const [showSignOutOptions, setShowSignOutOptions] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatColor, setNewCatColor] = useState(CATEGORY_COLOR_PRESETS[2]);
  const [catError, setCatError] = useState('');

  const categories: CategoryItem[] =
    settings.categories && settings.categories.length > 0
      ? settings.categories
      : DEFAULT_CATEGORIES;

  const handleUpdateCategory = (id: string, updates: Partial<CategoryItem>) => {
    const next = categories.map((cat) => (cat.id === id ? { ...cat, ...updates } : cat));
    onUpdateSettings({ categories: next });
  };

  const handleDeleteCategory = (id: string) => {
    if (categories.length <= 1) return;
    onUpdateSettings({ categories: categories.filter((cat) => cat.id !== id) });
  };

  const handleAddCategory = () => {
    const trimmed = newCatLabel.trim().slice(0, 30);
    if (!trimmed) {
      setCatError('نام دسته‌بندی را وارد کنید.');
      return;
    }
    if (categories.length >= MAX_CATEGORIES) {
      setCatError('حداکثر ۵ دسته‌بندی مجاز است.');
      return;
    }
    if (categories.some((c) => c.label.trim() === trimmed)) {
      setCatError('این نام دسته‌بندی قبلاً ثبت شده است.');
      return;
    }
    const newItem: CategoryItem = {
      id: `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      label: trimmed,
      color: newCatColor,
    };
    onUpdateSettings({ categories: [...categories, newItem] });
    setNewCatLabel('');
    setNewCatColor(CATEGORY_COLOR_PRESETS[(categories.length + 2) % CATEGORY_COLOR_PRESETS.length]);
    setCatError('');
  };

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

          {/* Account & Cloud Sync Section */}
          <div className="space-y-3 p-4 rounded-2xl bg-m3-surface-container-lowest border border-m3-outline-variant/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-m3-on-surface">
                <Cloud className="w-4 h-4 text-m3-primary" />
                <span>حساب کاربری و همگام‌سازی ابری</span>
              </div>
              {user && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    syncStatus === 'syncing'
                      ? 'bg-m3-primary-container text-m3-on-primary-container'
                      : syncStatus === 'offline' || syncStatus === 'error'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {syncStatus === 'syncing'
                    ? 'در حال همگام‌سازی...'
                    : syncStatus === 'offline'
                    ? 'آفلاین'
                    : syncStatus === 'error'
                    ? 'خطا در همگام‌سازی'
                    : 'همگام‌سازی‌شده'}
                </span>
              )}
            </div>

            {authError && (
              <div className="p-2.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-[11px] font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {user ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  {user.user_metadata?.avatar_url ? (
                    <img
                      src={user.user_metadata.avatar_url as string}
                      alt="آواتار کاربر"
                      className="w-10 h-10 rounded-full object-cover border border-m3-outline-variant/30"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-m3-primary text-m3-on-primary flex items-center justify-center font-bold text-sm">
                      {Array.from(
                        ((user.user_metadata?.full_name as string | undefined) ||
                          user.email ||
                          'ک'
                        ).trim()
                      )[0]?.toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-m3-on-surface truncate">
                      {(user.user_metadata?.full_name as string | undefined) || 'کاربر گوگل'}
                    </p>
                    <p className="text-[11px] text-m3-on-surface-variant truncate" dir="ltr">
                      {user.email}
                    </p>
                    <p className="text-[10px] text-m3-on-surface-variant/80 mt-0.5">
                      آخرین همگام‌سازی:{' '}
                      {lastSyncedAt
                        ? toPersianDigits(
                            new Date(lastSyncedAt).toLocaleTimeString('fa-IR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          )
                        : 'هنوز انجام نشده'}
                    </p>
                  </div>
                </div>

                {!showSignOutOptions ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={onSyncNow}
                      disabled={syncStatus === 'syncing'}
                      className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-m3-primary-container text-m3-on-primary-container hover:opacity-90 text-xs font-bold transition-all disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                      />
                      <span>همگام‌سازی اکنون</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowSignOutOptions(true)}
                      className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-m3-surface-container-high hover:bg-m3-error-container hover:text-m3-on-error-container text-xs font-bold text-m3-on-surface transition-all"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>خروج از حساب</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-3 rounded-2xl bg-m3-surface-container-low border border-m3-outline-variant/30 space-y-2 animate-fadeIn">
                    <p className="text-[11px] font-bold text-m3-on-surface">
                      وضعیت تسک‌های ذخیره شده روی این دستگاه هنگام خروج:
                    </p>
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowSignOutOptions(false);
                          onSignOut?.(false);
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-m3-surface-container-lowest hover:bg-m3-surface-container-high border border-m3-outline-variant/30 text-xs font-bold text-m3-on-surface text-right transition-all"
                      >
                        حفظ تسک‌ها روی این دستگاه
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSignOutOptions(false);
                          onSignOut?.(true);
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-m3-error text-m3-on-error hover:opacity-90 text-xs font-bold text-right transition-all"
                      >
                        پاک کردن تسک‌های این دستگاه
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowSignOutOptions(false)}
                        className="self-end px-3 py-1 text-[11px] font-semibold text-m3-on-surface-variant hover:underline"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-[11px] text-m3-on-surface-variant leading-relaxed">
                  در حال استفاده از حالت مهمان (ذخیره محلی) هستید. برای پشتیبان‌گیری خودکار و همگام‌سازی بین دستگاه‌ها وارد شوید.
                </p>
                {!isSupabaseConfigured ? (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                    تنظیمات Supabase در متغیرهای محیطی تعریف نشده است؛ حالت آفلاین/مهمان فعال است.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={onSignInWithGoogle}
                    disabled={isAuthLoading}
                    className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-2xl bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/30 text-xs font-bold text-m3-on-surface transition-all disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>{isAuthLoading ? 'در حال اتصال به گوگل...' : 'ورود با گوگل'}</span>
                  </button>
                )}
              </div>
            )}

            {canInstallPwa && onInstallPwa && (
              <div className="pt-2 border-t border-m3-outline-variant/20">
                <button
                  type="button"
                  onClick={onInstallPwa}
                  className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-m3-primary/10 hover:bg-m3-primary/15 text-m3-primary border border-m3-primary/20 text-xs font-bold transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>نصب اپلیکیشن (PWA)</span>
                </button>
              </div>
            )}
          </div>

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

          {/* Categories Management */}
          <div className="space-y-3 pt-2 border-t border-m3-outline-variant/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-m3-on-surface-variant">
                <Tag className="w-4 h-4 text-m3-primary" />
                <span>مدیریت دسته‌بندی‌ها</span>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-m3-surface-container-high text-m3-on-surface-variant">
                {toPersianDigits(categories.length)} / {toPersianDigits(MAX_CATEGORIES)}
              </span>
            </div>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center gap-2 p-2 rounded-2xl bg-m3-surface-container-lowest border border-m3-outline-variant/30"
                >
                  <label
                    className="relative w-7 h-7 rounded-full flex-shrink-0 cursor-pointer border border-m3-outline-variant/40 shadow-2xs overflow-hidden"
                    style={{ backgroundColor: cat.color }}
                    title="انتخاب رنگ دلخواه"
                  >
                    <input
                      type="color"
                      value={cat.color}
                      onChange={(e) => handleUpdateCategory(cat.id, { color: e.target.value })}
                      className="sr-only"
                      aria-label={`رنگ دسته‌بندی ${cat.label}`}
                    />
                  </label>

                  <input
                    type="text"
                    value={cat.label}
                    maxLength={30}
                    onChange={(e) => handleUpdateCategory(cat.id, { label: e.target.value })}
                    onBlur={(e) => {
                      const trimmed = e.target.value.trim();
                      if (!trimmed) {
                        handleUpdateCategory(cat.id, { label: 'دسته‌بندی' });
                      } else if (trimmed !== cat.label) {
                        handleUpdateCategory(cat.id, { label: trimmed });
                      }
                    }}
                    className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-m3-on-surface px-2 py-1 rounded-lg focus:bg-m3-surface-container-low focus:outline-none"
                    aria-label={`نام دسته‌بندی ${cat.label}`}
                  />

                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    disabled={categories.length <= 1}
                    title={
                      categories.length <= 1
                        ? 'حداقل یک دسته‌بندی باید باقی بماند'
                        : 'حذف دسته‌بندی'
                    }
                    className="p-1.5 rounded-full text-m3-on-surface-variant hover:text-m3-error hover:bg-m3-error-container/40 transition-colors disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {categories.length < MAX_CATEGORIES ? (
              <div className="p-2.5 rounded-2xl bg-m3-surface-container-low border border-m3-outline-variant/25 space-y-2">
                <div className="flex items-center gap-2">
                  <label
                    className="relative w-7 h-7 rounded-full flex-shrink-0 cursor-pointer border border-m3-outline-variant/40 shadow-2xs"
                    style={{ backgroundColor: newCatColor }}
                    title="انتخاب رنگ دلخواه"
                  >
                    <input
                      type="color"
                      value={newCatColor}
                      onChange={(e) => setNewCatColor(e.target.value)}
                      className="sr-only"
                      aria-label="انتخاب رنگ دسته‌بندی جدید"
                    />
                  </label>

                  <input
                    type="text"
                    value={newCatLabel}
                    maxLength={30}
                    onChange={(e) => {
                      setNewCatLabel(e.target.value);
                      if (catError) setCatError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCategory();
                      }
                    }}
                    placeholder="نام دسته‌بندی جدید..."
                    className="flex-1 min-w-0 bg-m3-surface-container-lowest border border-m3-outline-variant/30 rounded-xl px-2.5 py-1.5 text-xs text-m3-on-surface placeholder-m3-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-m3-primary"
                  />

                  <button
                    type="button"
                    onClick={handleAddCategory}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-m3-primary text-m3-on-primary text-xs font-bold hover:opacity-90 transition-opacity flex-shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] text-m3-on-surface-variant">رنگ‌های پیشنهادی:</span>
                  {CATEGORY_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewCatColor(preset)}
                      className={`w-4 h-4 rounded-full transition-transform ${
                        newCatColor === preset
                          ? 'ring-2 ring-m3-primary ring-offset-1 ring-offset-m3-surface-container-low scale-110'
                          : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: preset }}
                      aria-label={`رنگ ${preset}`}
                    />
                  ))}
                </div>

                {catError && (
                  <p className="text-[11px] font-medium text-m3-error">{catError}</p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-m3-on-surface-variant/80">
                حداکثر ۵ دسته‌بندی قابل تعریف است.
              </p>
            )}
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
