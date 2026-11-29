import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface M3SelectOption {
  value: string;
  label: string;
}

interface M3SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: M3SelectOption[];
  ariaLabel?: string;
  variant?: 'compact' | 'field';
  className?: string;
}

export const M3Select: React.FC<M3SelectProps> = ({
  value,
  onChange,
  options,
  ariaLabel,
  variant = 'compact',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const triggerClass =
    variant === 'field'
      ? 'w-full px-4 py-2.5 gap-3 rounded-2xl bg-m3-surface-container-lowest border border-m3-outline-variant/30 hover:border-m3-outline-variant/60 focus-visible:border-m3-primary text-xs font-medium text-m3-on-surface'
      : 'px-3.5 py-1.5 gap-2.5 rounded-xl bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/25 text-xs font-medium text-m3-on-surface';

  return (
    <div ref={containerRef} className={`relative ${variant === 'field' ? 'w-full' : ''} ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className={`flex items-center justify-between outline-none transition-all cursor-pointer m3-state-layer ${triggerClass} ${
          isOpen ? 'ring-1 ring-m3-primary border-m3-primary' : ''
        }`}
      >
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-m3-on-surface-variant flex-shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-m3-primary' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute top-full mt-1.5 right-0 min-w-full w-max max-w-[260px] max-h-60 overflow-y-auto z-50 bg-m3-surface-container-lowest rounded-2xl border border-m3-outline-variant/30 shadow-m3-3 p-1.5 animate-fadeIn space-y-0.5"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs transition-colors text-right ${
                  isSelected
                    ? 'bg-m3-primary-container text-m3-on-primary-container font-bold'
                    : 'text-m3-on-surface hover:bg-m3-surface-container-high font-medium'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
