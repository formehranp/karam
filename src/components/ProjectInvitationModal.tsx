import React, { useState } from 'react';
import { FolderKanban, Check, X, Mail } from 'lucide-react';
import { ProjectInvitation } from '../types';
import { toPersianDigits } from '../utils/jalali';

interface ProjectInvitationModalProps {
  invitations: ProjectInvitation[];
  onAccept: (invitation: ProjectInvitation) => Promise<void>;
  onDecline: (invitation: ProjectInvitation) => Promise<void>;
}

export const ProjectInvitationModal: React.FC<ProjectInvitationModalProps> = ({
  invitations,
  onAccept,
  onDecline,
}) => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (invitations.length === 0) return null;

  const current = invitations[0];

  const handleAction = async (accept: boolean) => {
    setError(null);
    setIsBusy(true);
    try {
      if (accept) {
        await onAccept(current);
      } else {
        await onDecline(current);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت پاسخ دعوت‌نامه');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-invitation-title"
        className="w-full max-w-md bg-m3-surface-container rounded-3xl border border-m3-outline-variant/30 shadow-m3-3 overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-m3-outline-variant/20">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h3 id="project-invitation-title" className="text-base font-bold text-m3-on-surface">
                دعوت به پروژه تیمی
              </h3>
              {invitations.length > 1 && (
                <span className="text-[11px] text-m3-primary font-semibold">
                  {toPersianDigits(invitations.length)} دعوت‌نامه در انتظار تایید
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 flex flex-col gap-4">
          <div className="p-4 rounded-2xl bg-m3-surface-container-low border border-m3-outline-variant/25 flex flex-col gap-2">
            <span className="text-xs text-m3-on-surface-variant">نام پروژه:</span>
            <p className="text-lg font-black text-m3-on-surface">{current.projectName}</p>
            <div className="flex items-center gap-1.5 text-xs text-m3-on-surface-variant pt-1">
              <Mail className="w-3.5 h-3.5 text-m3-primary flex-shrink-0" />
              <span>دعوت از طرف:</span>
              <span dir="ltr" className="font-semibold text-m3-on-surface">
                {current.ownerEmail}
              </span>
            </div>
          </div>

          <p className="text-xs text-m3-on-surface-variant leading-relaxed">
            با پذیرش این دعوت، تب پروژه «<strong className="text-m3-on-surface">{current.projectName}</strong>» کنار تب کارهای روزانه شما اضافه می‌شود و می‌توانید تسک‌های این پروژه را مشاهده و پیگیری کنید.
          </p>

          {error && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-m3-error-container text-m3-on-error-container text-xs font-medium">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAction(false)}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-m3-surface-container-high hover:bg-m3-error-container hover:text-m3-on-error-container text-m3-on-surface text-xs font-bold transition-all disabled:opacity-50"
            >
              <X className="w-4 h-4" />
              <span>رد دعوت</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleAction(true)}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-m3-primary text-m3-on-primary hover:opacity-90 active:scale-95 text-xs font-bold transition-all shadow-sm disabled:opacity-50"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{isBusy ? 'در حال ثبت...' : 'قبول دعوت'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
