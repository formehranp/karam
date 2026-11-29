import React, { useState, useEffect, useMemo } from 'react';
import { Settings, Moon, Sun, Monitor, Calendar, RefreshCw, WifiOff } from 'lucide-react';
import { getIranTimeInfo, IranTimeInfo } from '../utils/iranTime';
import { formatJalaliDateText, getTodayJalali } from '../utils/jalali';
import { UserSettings, SyncStatus } from '../types';
import { AuthUser } from '../services/auth';
import { WeatherWidget } from './WeatherWidget';
import { KaramLogo } from './KaramLogo';

interface ClockHeaderProps {
  settings: UserSettings;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onOpenCalendar: () => void;
  user?: AuthUser | null;
  syncStatus?: SyncStatus;
  isAuthLoading?: boolean;
  onSignInWithGoogle?: () => void;
}

interface LiveClockProps {
  clockFormat24: boolean;
  showSeconds: boolean;
  userName: string;
}

const LiveClock: React.FC<LiveClockProps> = React.memo(
  ({ clockFormat24, showSeconds, userName }) => {
    const [timeInfo, setTimeInfo] = useState<IranTimeInfo>(() =>
      getIranTimeInfo(clockFormat24, showSeconds, userName)
    );

    // 1s tick when showSeconds is active; 15s interval when showSeconds is disabled
    useEffect(() => {
      const updateTime = () => {
        setTimeInfo(getIranTimeInfo(clockFormat24, showSeconds, userName));
      };

      updateTime();
      const intervalMs = showSeconds ? 1000 : 15000;
      const interval = setInterval(updateTime, intervalMs);

      const handleVisibility = () => {
        if (document.visibilityState === 'visible') {
          updateTime();
        }
      };

      document.addEventListener('visibilitychange', handleVisibility);

      return () => {
        clearInterval(interval);
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }, [clockFormat24, showSeconds, userName]);

    // Recompute Jalali date string only when the Tehran calendar date actually changes
    const jalaliDateText = useMemo(() => {
      return formatJalaliDateText(getTodayJalali(), true);
    }, [timeInfo.gregorianDateString]);

    return (
      <div className="order-3 w-full md:order-2 md:w-auto flex flex-col items-center justify-center text-center">
        <div className="flex items-baseline gap-2 select-all">
          <span className="text-3xl md:text-4xl font-black tracking-tight text-m3-on-surface font-sans tabular-nums drop-shadow-xs">
            {timeInfo.timeString}
          </span>
          {timeInfo.periodText && (
            <span className="text-xs font-bold text-m3-primary px-2 py-0.5 rounded-lg bg-m3-primary-container">
              {timeInfo.periodText}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 mt-1 text-xs text-m3-on-surface-variant">
          <span className="font-bold text-m3-on-surface">{timeInfo.greeting}</span>
          <span className="opacity-40">•</span>
          <span className="font-medium text-m3-on-surface">{jalaliDateText}</span>
        </div>

        <div className="text-[11px] text-m3-on-surface-variant/70 mt-0.5" dir="ltr">
          {timeInfo.gregorianDateString}
        </div>
      </div>
    );
  }
);

LiveClock.displayName = 'LiveClock';

export const ClockHeader: React.FC<ClockHeaderProps> = ({
  settings,
  onOpenSettings,
  onToggleTheme,
  onOpenCalendar,
  user = null,
  syncStatus = 'idle',
  isAuthLoading = false,
  onSignInWithGoogle,
}) => {
  const getThemeIcon = () => {
    if (settings.themeMode === 'light') return <Sun className="w-4 h-4 md:w-5 md:h-5 text-amber-500" />;
    if (settings.themeMode === 'dark') return <Moon className="w-4 h-4 md:w-5 md:h-5 text-m3-primary" />;
    return <Monitor className="w-4 h-4 md:w-5 md:h-5 text-m3-primary" />;
  };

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
      {/* Unified Responsive Row: Renders WeatherWidget & controls ONCE in DOM */}
      <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-y-3 gap-x-2 w-full">
        {/* RIGHT SIDE (Start in RTL): Logo «کارام» */}
        <div className="order-1 flex items-center gap-2.5 select-none">
          <div className="w-10 h-10 rounded-full bg-m3-primary text-m3-on-primary flex items-center justify-center shadow-xs p-2.5">
            <KaramLogo className="w-4 h-4" />
          </div>
          <span className="text-xl font-black tracking-tight text-m3-primary leading-tight">
            کارام
          </span>
        </div>

        {/* CENTER: Isolated LiveClock so ticking does not re-render WeatherWidget or header */}
        <LiveClock
          clockFormat24={settings.clockFormat24}
          showSeconds={settings.showSeconds}
          userName={settings.userName}
        />

        {/* LEFT SIDE (End in RTL): Single Action Buttons Cluster */}
        <div className="order-2 md:order-3 flex items-center gap-1.5 md:gap-2">
          {settings.showWeather !== false && (
            <WeatherWidget
              cityId={settings.city || 'tehran'}
              onOpenSettings={onOpenSettings}
            />
          )}

          {user ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="h-9 md:h-10 pl-2.5 pr-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/30 flex items-center gap-2 transition-all duration-200 m3-state-layer shadow-xs"
              title={`${userDisplayName} - وضعیت همگام‌سازی`}
              aria-label="تنظیمات حساب کاربری و همگام‌سازی"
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
            onSignInWithGoogle && (
              <button
                type="button"
                onClick={onSignInWithGoogle}
                disabled={isAuthLoading}
                className="h-9 md:h-10 px-3 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/30 text-xs font-bold text-m3-on-surface flex items-center gap-2 transition-all duration-200 m3-state-layer shadow-xs disabled:opacity-60"
                title="ورود با گوگل و همگام‌سازی ابری"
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
                <span className="hidden sm:inline whitespace-nowrap">
                  {isAuthLoading ? 'در حال ورود...' : 'ورود با گوگل'}
                </span>
              </button>
            )
          )}

          <button
            onClick={onOpenCalendar}
            className="p-2 md:p-2.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high text-m3-primary transition-all duration-200 m3-state-layer shadow-xs"
            title="تقویم هجری شمسی و مناسبت‌ها"
            aria-label="تقویم هجری شمسی"
          >
            <Calendar className="w-4 h-4 md:w-5 md:h-5" />
          </button>

          <button
            onClick={onToggleTheme}
            className="p-2 md:p-2.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high text-m3-on-surface transition-all duration-200 m3-state-layer shadow-xs"
            title="تغییر تم روشنایی / تاریکی"
            aria-label="تغییر تم روشنایی / تاریکی"
          >
            {getThemeIcon()}
          </button>

          <button
            onClick={onOpenSettings}
            className="p-2 md:p-2.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high text-m3-on-surface transition-all duration-200 m3-state-layer shadow-xs"
            title="تنظیمات"
            aria-label="تنظیمات"
          >
            <Settings className="w-4 h-4 md:w-5 md:h-5" />
          </button>
        </div>
      </div>
    </header>
  );
};
