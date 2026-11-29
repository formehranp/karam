import React, { useState, useEffect } from 'react';
import { Calendar, RefreshCw, WifiOff, User } from 'lucide-react';
import { formatJalaliDateText, getTodayJalali, formatJalaliDateISO } from '../utils/jalali';
import { UserSettings, SyncStatus } from '../types';
import { AuthUser } from '../services/auth';
import { WeatherWidget } from './WeatherWidget';
import { KaramLogo } from './KaramLogo';

interface ClockHeaderProps {
  settings: UserSettings;
  onOpenSettings: () => void;
  onOpenCalendar: () => void;
  user?: AuthUser | null;
  syncStatus?: SyncStatus;
}

export const ClockHeader: React.FC<ClockHeaderProps> = ({
  settings,
  onOpenSettings,
  onOpenCalendar,
  user = null,
  syncStatus = 'idle',
}) => {
  const [jalaliDateText, setJalaliDateText] = useState<string>(() =>
    formatJalaliDateText(getTodayJalali(), true)
  );

  // Keep Jalali date updated across midnight rollover and tab visibility changes
  useEffect(() => {
    let lastISO = formatJalaliDateISO(getTodayJalali());
    const syncDate = () => {
      const today = getTodayJalali();
      const nextISO = formatJalaliDateISO(today);
      if (nextISO !== lastISO) {
        lastISO = nextISO;
        setJalaliDateText(formatJalaliDateText(today, true));
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncDate();
      }
    };

    const interval = setInterval(syncDate, 60 * 1000);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const userDisplayName =
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email ||
    'کاربر';
  const userAvatar = user?.user_metadata?.avatar_url as string | undefined;
  const userInitial = Array.from(userDisplayName.trim())[0]?.toUpperCase() || 'ک';

  const renderSyncIndicator = () => {
    if (syncStatus === 'syncing') {
      return (
        <RefreshCw
          className="w-3 h-3 text-m3-primary animate-spin"
          aria-label="در حال همگام‌سازی"
        />
      );
    }
    if (syncStatus === 'offline' || syncStatus === 'error') {
      return (
        <WifiOff
          className="w-3 h-3 text-amber-500"
          aria-label="آفلاین"
        />
      );
    }
    return (
      <span
        className="w-2 h-2 rounded-full bg-emerald-500"
        title="همگام‌سازی شده"
        aria-label="همگام‌سازی شده"
      />
    );
  };

  return (
    <header className="w-full py-3 px-2">
      <div className="flex items-center justify-between gap-2 w-full">
        {/* RIGHT SIDE (Start in RTL): Logo «کارام» */}
        <div className="flex items-center gap-2.5 select-none">
          <div className="w-10 h-10 rounded-full bg-m3-primary text-m3-on-primary flex items-center justify-center shadow-xs p-2.5">
            <KaramLogo className="w-4 h-4" />
          </div>
          <span className="text-xl font-black tracking-tight text-m3-primary leading-tight">
            کارام
          </span>
        </div>

        {/* LEFT SIDE (End in RTL): Weather, Jalali Date Pill & Profile/Settings */}
        <div className="flex items-center gap-1.5 md:gap-2">
          {settings.showWeather !== false && (
            <WeatherWidget
              cityId={settings.city || 'tehran'}
              onOpenSettings={onOpenSettings}
            />
          )}

          <button
            type="button"
            onClick={onOpenCalendar}
            className="h-9 md:h-10 px-3 md:px-3.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/30 flex items-center gap-2 transition-all duration-200 text-xs font-bold text-m3-on-surface select-none shadow-xs hover:shadow-sm m3-state-layer cursor-pointer"
            title="تقویم هجری شمسی و مناسبت‌ها"
            aria-label="تقویم هجری شمسی"
          >
            <Calendar className="w-4 h-4 text-m3-primary flex-shrink-0" />
            <span className="whitespace-nowrap">{jalaliDateText}</span>
          </button>

          {/* Merged Profile & Settings Button */}
          {user ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="h-9 md:h-10 pl-2.5 pr-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/30 flex items-center gap-2 transition-all duration-200 m3-state-layer shadow-xs"
              title={`${userDisplayName} - تنظیمات و وضعیت همگام‌سازی`}
              aria-label="تنظیمات و حساب کاربری"
            >
              {userAvatar ? (
                <img
                  src={userAvatar}
                  alt={userDisplayName}
                  className="w-6 h-6 md:w-7 md:h-7 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="w-6 h-6 md:w-7 md:h-7 rounded-full bg-m3-primary text-m3-on-primary text-xs font-bold flex items-center justify-center">
                  {userInitial}
                </span>
              )}
              {renderSyncIndicator()}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-2 md:p-2.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high text-m3-on-surface transition-all duration-200 m3-state-layer shadow-xs"
              title="حساب کاربری و تنظیمات"
              aria-label="حساب کاربری و تنظیمات"
            >
              <User className="w-4 h-4 md:w-5 md:h-5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
