import React, { useEffect } from 'react';
import {
  X,
  Sun,
  Cloud,
  CloudSun,
  CloudRain,
  CloudSnow,
  CloudLightning,
  Settings,
} from 'lucide-react';
import { WeatherData } from '../utils/weather';

interface WeatherForecastModalProps {
  isOpen: boolean;
  onClose: () => void;
  weather: WeatherData;
  onOpenSettings?: () => void;
}

function getForecastIcon(code: number, className = 'w-4 h-4') {
  if (code === 0 || code === 1) {
    return <Sun className={`${className} text-amber-500`} />;
  }
  if (code === 2) {
    return <CloudSun className={`${className} text-emerald-500`} />;
  }
  if (code === 3 || code === 45 || code === 48) {
    return <Cloud className={`${className} text-m3-on-surface-variant`} />;
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return <CloudSnow className={`${className} text-sky-400`} />;
  }
  if (code >= 95) {
    return <CloudLightning className={`${className} text-amber-500`} />;
  }
  return <CloudRain className={`${className} text-sky-500`} />;
}

export const WeatherForecastModal: React.FC<WeatherForecastModalProps> = ({
  isOpen,
  onClose,
  weather,
  onOpenSettings,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const forecast = weather.forecast || [];

  // Build minimal SVG chart coordinates for 7 days
  const width = 460;
  const height = 132;
  const padX = 28;
  const padTop = 28;
  const padBottom = 18;
  const chartHeight = height - padTop - padBottom;

  const allTemps = forecast.flatMap((d) => [d.tempMax, d.tempMin]);
  const maxTemp = allTemps.length ? Math.max(...allTemps) : weather.temperature + 2;
  const minTemp = allTemps.length ? Math.min(...allTemps) : weather.temperature - 2;
  const span = Math.max(maxTemp - minTemp, 4);

  const getX = (idx: number) => {
    if (forecast.length <= 1) return width / 2;
    const step = (width - padX * 2) / (forecast.length - 1);
    // RTL visual flow: today on right -> future days toward left
    return width - padX - idx * step;
  };

  const getY = (temp: number) => {
    return padTop + ((maxTemp - temp) / span) * chartHeight;
  };

  const maxPoints = forecast.map((d, idx) => ({
    x: getX(idx),
    y: getY(d.tempMax),
    label: `${d.tempMaxFa}°`,
  }));

  const minPoints = forecast.map((d, idx) => ({
    x: getX(idx),
    y: getY(d.tempMin),
  }));

  const maxPathD = maxPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const minPathD = minPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPathD =
    maxPoints.length > 1
      ? `${maxPathD} L ${maxPoints[maxPoints.length - 1].x.toFixed(1)} ${height - padBottom} L ${maxPoints[0].x.toFixed(1)} ${height - padBottom} Z`
      : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="weather-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-m3-surface-container rounded-3xl border border-m3-outline-variant/30 shadow-m3-3 p-6 flex flex-col gap-5 animate-scaleUp"
        dir="rtl"
      >
        {/* Minimal Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center">
              {getForecastIcon(weather.weatherCode, 'w-6 h-6')}
            </div>
            <div>
              <h3 id="weather-modal-title" className="text-base font-bold text-m3-on-surface">
                پیش‌بینی ۷ روزه {weather.cityName}
              </h3>
              <p className="text-xs text-m3-on-surface-variant mt-0.5">
                دمای فعلی: {weather.temperatureFa}°C ({weather.categoryLabel})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="p-2 rounded-full text-m3-on-surface-variant hover:bg-m3-surface-container-highest transition-colors"
                title="تغییر شهر در تنظیمات"
                aria-label="تغییر شهر"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-m3-on-surface-variant hover:bg-m3-surface-container-highest transition-colors"
              title="بستن"
              aria-label="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Minimal Temperature Chart */}
        {forecast.length > 0 ? (
          <>
            <div className="rounded-2xl bg-m3-surface-container-lowest border border-m3-outline-variant/25 px-3 py-2.5">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-32 overflow-visible text-m3-primary"
                aria-label="نمودار دمای ۷ روز آینده"
              >
                <defs>
                  <linearGradient id="weatherAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {areaPathD && <path d={areaPathD} fill="url(#weatherAreaGrad)" />}

                {/* Min temperature dashed line */}
                {minPathD && (
                  <path
                    d={minPathD}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.32"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    strokeLinecap="round"
                  />
                )}

                {/* Max temperature line */}
                {maxPathD && (
                  <path
                    d={maxPathD}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Points & Max labels */}
                {maxPoints.map((pt, idx) => (
                  <g key={idx}>
                    <text
                      x={pt.x}
                      y={pt.y - 10}
                      textAnchor="middle"
                      className="fill-m3-on-surface text-[11px] font-bold"
                    >
                      {pt.label}
                    </text>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="3.8"
                      className="fill-m3-primary stroke-m3-surface-container-lowest"
                      strokeWidth="1.8"
                    />
                  </g>
                ))}
              </svg>
            </div>

            {/* Compact 7-Day Strip */}
            <div className="grid grid-cols-7 gap-2">
              {forecast.map((day, idx) => (
                <div
                  key={day.dateISO || idx}
                  className={`flex flex-col items-center justify-center py-3 px-1.5 rounded-2xl border text-center ${
                    idx === 0
                      ? 'bg-m3-primary-container/40 border-m3-primary/40'
                      : 'bg-m3-surface-container-lowest border-m3-outline-variant/25'
                  }`}
                >
                  <span className="text-[10.5px] sm:text-[11px] font-bold text-m3-on-surface whitespace-nowrap">
                    {idx === 0 ? 'امروز' : day.dayLabel}
                  </span>
                  <div className="my-2">{getForecastIcon(day.weatherCode, 'w-5 h-5')}</div>
                  <span className="text-xs font-extrabold text-m3-on-surface tabular-nums">
                    {day.tempMaxFa}°
                  </span>
                  <span className="text-[11px] text-m3-on-surface-variant tabular-nums mt-0.5">
                    {day.tempMinFa}°
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs text-center text-m3-on-surface-variant py-4">
            اطلاعات پیش‌بینی در حال حاضر در دسترس نیست.
          </p>
        )}
      </div>
    </div>
  );
};
