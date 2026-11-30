import React, { useState, useEffect } from 'react';
import { X, Tag, Trash2 } from 'lucide-react';
import { CategoryItem } from '../types';
import { CATEGORY_COLOR_PRESETS } from '../utils/categories';

interface CategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCategories: CategoryItem[];
  initialCategory?: CategoryItem | null;
  onSave: (data: { label: string; color: string }, existingId?: string) => void;
  onDelete?: (id: string) => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  isOpen,
  onClose,
  existingCategories,
  initialCategory = null,
  onSave,
  onDelete,
}) => {
  const [label, setLabel] = useState('');
  const [color, setColor] = useState(CATEGORY_COLOR_PRESETS[2]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialCategory) {
      setLabel(initialCategory.label);
      setColor(initialCategory.color);
    } else {
      setLabel('');
      setColor(
        CATEGORY_COLOR_PRESETS[existingCategories.length % CATEGORY_COLOR_PRESETS.length]
      );
    }
    setError('');
  }, [isOpen, initialCategory, existingCategories.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim().slice(0, 30);
    if (!trimmed) {
      setError('نام دسته‌بندی را وارد کنید.');
      return;
    }
    const isDuplicate = existingCategories.some(
      (c) => c.label.trim() === trimmed && c.id !== initialCategory?.id
    );
    if (isDuplicate) {
      setError('این نام دسته‌بندی قبلاً ثبت شده است.');
      return;
    }

    onSave({ label: trimmed, color }, initialCategory?.id);
    onClose();
  };

  const canDelete = Boolean(initialCategory && onDelete && existingCategories.length > 1);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={initialCategory ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی جدید'}
    >
      <div
        className="w-full max-w-sm bg-m3-surface-container rounded-3xl shadow-m3-3 border border-m3-outline-variant/20 overflow-hidden animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-m3-outline-variant/20">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-m3-primary" />
            <h3 className="text-sm font-bold text-m3-on-surface">
              {initialCategory ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی جدید'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-m3-surface-container-high text-m3-on-surface-variant transition-colors"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-m3-on-surface-variant">
              نام دسته‌بندی
            </label>
            <input
              type="text"
              value={label}
              maxLength={30}
              autoFocus
              onChange={(e) => {
                setLabel(e.target.value);
                if (error) setError('');
              }}
              placeholder="مثلاً: مطالعه، ورزش، پروژه..."
              className="w-full bg-m3-surface-container-lowest border border-m3-outline-variant/40 rounded-2xl px-3.5 py-2.5 text-xs text-m3-on-surface placeholder-m3-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-m3-primary/40"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-m3-on-surface-variant">
              رنگ دسته‌بندی
            </label>
            <div className="flex items-center gap-2.5 flex-wrap">
              <label
                className="relative w-8 h-8 rounded-full flex-shrink-0 cursor-pointer border-2 border-m3-outline-variant/40 shadow-2xs"
                style={{ backgroundColor: color }}
                title="انتخاب رنگ دلخواه"
              >
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="sr-only"
                  aria-label="انتخاب رنگ دلخواه"
                />
              </label>

              <div className="h-5 w-px bg-m3-outline-variant/30" />

              {CATEGORY_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  className={`w-6 h-6 rounded-full transition-transform ${
                    color.toLowerCase() === preset.toLowerCase()
                      ? 'ring-2 ring-m3-primary ring-offset-2 ring-offset-m3-surface-container scale-110'
                      : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: preset }}
                  aria-label={`انتخاب رنگ ${preset}`}
                />
              ))}
            </div>
          </div>

          {error && <p className="text-xs font-medium text-m3-error">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-2">
            {canDelete ? (
              <button
                type="button"
                onClick={() => {
                  if (initialCategory && onDelete) {
                    onDelete(initialCategory.id);
                    onClose();
                  }
                }}
                className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-m3-error hover:bg-m3-error-container/50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-m3-on-surface-variant hover:bg-m3-surface-container-high transition-colors"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-m3-primary text-m3-on-primary text-xs font-bold hover:opacity-90 transition-opacity shadow-xs"
              >
                {initialCategory ? 'ذخیره' : 'افزودن'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
