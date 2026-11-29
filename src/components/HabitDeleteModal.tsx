import React, { useEffect } from 'react';
import { Trash2, X, Calendar, Layers } from 'lucide-react';
import { Task } from '../types';
import { parseJalaliDateString, formatJalaliDateText } from '../utils/jalali';

interface HabitDeleteModalProps {
  task: Task | null;
  onClose: () => void;
  onDeleteSingle: () => void;
  onDeleteAll: () => void;
}

export const HabitDeleteModal: React.FC<HabitDeleteModalProps> = ({
  task,
  onClose,
  onDeleteSingle,
  onDeleteAll,
}) => {
  useEffect(() => {
    if (!task) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [task, onClose]);

  if (!task) return null;

  const dateText = formatJalaliDateText(parseJalaliDateString(task.dueDate), false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="habit-delete-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-m3-surface-container rounded-3xl border border-m3-outline-variant/30 shadow-m3-3 p-6 flex flex-col gap-4 animate-scaleUp"
        dir="rtl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-m3-error-container text-m3-on-error-container flex items-center justify-center">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 id="habit-delete-title" className="text-base font-bold text-m3-on-surface">
              حذف عادت تکرارشونده
            </h3>
          </div>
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

        <p className="text-xs leading-relaxed text-m3-on-surface-variant">
          عادت <span className="font-bold text-m3-on-surface">«{task.title}»</span> در چند روز برنامه‌ریزی شده است. مایل به حذف کدام مورد هستید؟
        </p>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={onDeleteSingle}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-m3-surface-container-lowest hover:bg-m3-surface-container-high border border-m3-outline-variant/30 text-xs font-bold text-m3-on-surface transition-all"
          >
            <span className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-m3-primary" />
              <span>فقط همین روز ({dateText})</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onDeleteAll}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-m3-error text-m3-on-error hover:opacity-90 text-xs font-bold transition-all shadow-xs"
          >
            <span className="flex items-center gap-2">
              <Layers className="w-4 h-4" />
              <span>کل روزهای ست‌شده این عادت</span>
            </span>
          </button>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs font-semibold text-m3-on-surface-variant hover:bg-m3-surface-container-high transition-colors"
          >
            انصراف
          </button>
        </div>
      </div>
    </div>
  );
};
