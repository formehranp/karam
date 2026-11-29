import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Catches unexpected rendering errors across the app and shows a
 * Material Design 3 Persian recovery screen instead of a blank page.
 */
export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'خطای ناشناخته',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('Karam ErrorBoundary caught an error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetSettings = () => {
    try {
      window.localStorage.removeItem('user_settings');
    } catch {
      // Ignore localStorage error
    }

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.remove(['user_settings'], () => {
        window.location.reload();
      });
    } else {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-m3-surface text-m3-on-surface flex items-center justify-center p-4 font-sans"
        >
          <div
            role="alert"
            className="w-full max-w-md bg-m3-surface-container rounded-3xl border border-m3-outline-variant/30 shadow-m3-3 p-6 md:p-8 text-center space-y-5"
          >
            <div className="w-14 h-14 rounded-full bg-m3-error-container text-m3-on-error-container mx-auto flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h1 className="text-lg font-extrabold text-m3-on-surface">
                متأسفانه خطای غیرمنتظره‌ای رخ داد
              </h1>
              <p className="text-xs leading-relaxed text-m3-on-surface-variant">
                برنامه با یک خطای پیش‌بینی‌نشده مواجه شد. می‌توانید صفحه را بارگذاری مجدد کنید یا در صورت تکرار خطا، تنظیمات را به حالت پیش‌فرض برگردانید (کارهای شما حفظ می‌شوند).
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-m3-primary text-m3-on-primary text-xs font-bold hover:opacity-90 active:scale-95 transition-all shadow-sm"
              >
                <RefreshCw className="w-4 h-4" />
                <span>بارگذاری مجدد</span>
              </button>

              <button
                type="button"
                onClick={this.handleResetSettings}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-m3-surface-container-highest text-m3-on-surface hover:bg-m3-error-container hover:text-m3-on-error-container text-xs font-bold active:scale-95 transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>ریست تنظیمات</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
