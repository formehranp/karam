import React, { useState } from 'react';
import { Plus, X, Globe } from 'lucide-react';
import { QuickLink } from '../types';
import { QuickLinkModal } from './QuickLinkModal';
import { sanitizeUrl } from '../utils/url';

interface QuickLinksProps {
  links: QuickLink[];
  onAddLink: (link: QuickLink) => void;
  onRemoveLink: (id: string) => void;
}

export const QuickLinks: React.FC<QuickLinksProps> = ({
  links,
  onAddLink,
  onRemoveLink,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});

  const handleSaveModal = (data: { title: string; url: string }) => {
    const safeUrl = sanitizeUrl(data.url);
    if (!safeUrl) return;
    onAddLink({
      id: 'link-' + Date.now(),
      title: data.title,
      url: safeUrl,
    });
  };

  // Helper to get favicon safely from sanitized http/https URL
  const getFaviconUrl = (safeUrl: string) => {
    try {
      const parsed = new URL(safeUrl);
      return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;
    } catch {
      return '';
    }
  };

  const getFallbackLetter = (title: string) => {
    const chars = Array.from(title.trim());
    return chars[0] || '';
  };

  return (
    <div className="w-full max-w-4xl mx-auto my-1 px-2 select-none">
      <div className="flex items-center justify-center flex-wrap gap-3">
        {/* ADD SHORTCUT BUTTON: Opens standard M3 popup modal */}
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="group relative w-11 h-11 rounded-full bg-m3-surface-container-low hover:bg-m3-surface-container-high border border-dashed border-m3-outline-variant/70 text-m3-on-surface-variant hover:text-m3-primary flex items-center justify-center transition-all duration-200 hover:scale-105 shadow-2xs"
          title="افزودن میانبر جدید (پاپ‌آپ)"
          aria-label="افزودن میانبر جدید"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <div className="absolute -bottom-8 pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-150 px-2 py-0.5 rounded-xl bg-m3-on-surface text-m3-surface text-[11px] font-bold whitespace-nowrap shadow-md z-30 scale-95 group-hover:scale-100">
            افزودن سایت
          </div>
        </button>

        {/* SHORTCUTS: Icon-only round circles with hover tooltip and offline fallback */}
        {links.map((link) => {
          const safeUrl = sanitizeUrl(link.url);
          if (!safeUrl) return null;

          const iconKey = `${link.id}:${safeUrl}`;
          const faviconUrl = getFaviconUrl(safeUrl);
          const showFallback = !faviconUrl || Boolean(failedIcons[iconKey]);
          const fallbackLetter = getFallbackLetter(link.title);

          return (
            <div
              key={link.id}
              className="group relative flex items-center justify-center w-11 h-11 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/30 hover:border-m3-outline-variant/60 transition-all duration-200 hover:scale-105 shadow-2xs"
            >
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!sanitizeUrl(link.url)) {
                    e.preventDefault();
                  }
                }}
                className="w-full h-full flex items-center justify-center p-2.5 rounded-full"
                aria-label={link.title}
                title={`باز کردن ${link.title} در تب جدید`}
              >
                {showFallback ? (
                  <span className="w-6 h-6 rounded-full bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center text-xs font-extrabold leading-none">
                    {fallbackLetter || <Globe className="w-3.5 h-3.5" />}
                  </span>
                ) : (
                  <img
                    src={faviconUrl}
                    alt={link.title}
                    className="w-5 h-5 rounded-full object-contain pointer-events-none"
                    onError={() =>
                      setFailedIcons((prev) => ({ ...prev, [iconKey]: true }))
                    }
                  />
                )}
              </a>

              <div className="absolute -bottom-8 pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-150 px-2.5 py-1 rounded-xl bg-m3-on-surface text-m3-surface text-[11px] font-bold whitespace-nowrap shadow-md z-30 scale-95 group-hover:scale-100">
                {link.title}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onRemoveLink(link.id);
                }}
                className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 w-4 h-4 rounded-full bg-m3-error text-m3-on-error flex items-center justify-center transition-all shadow-xs z-20 hover:scale-110"
                title="حذف میانبر"
                aria-label="حذف میانبر"
              >
                <X className="w-2.5 h-2.5 stroke-[3]" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Standard M3 Design Popup Modal */}
      <QuickLinkModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveModal}
      />
    </div>
  );
};
