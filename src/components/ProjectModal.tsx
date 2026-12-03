import React, { useState, useEffect } from 'react';
import {
  X,
  FolderPlus,
  Mail,
  Plus,
  Crown,
  Users,
  Trash2,
  CheckCircle2,
  Clock,
  XCircle,
  LogIn,
} from 'lucide-react';
import { AuthUser } from '../services/auth';
import { Project } from '../types';
import { isValidEmail, MAX_PROJECT_INVITEES, normalizeEmail } from '../services/projects';
import { toPersianDigits } from '../utils/jalali';

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: AuthUser | null;
  onSignInWithGoogle: () => void;
  /** When provided, modal opens in "edit / manage members" mode for this project */
  existingProject?: Project | null;
  onCreateProject: (name: string, memberEmails: string[]) => Promise<Project>;
  onUpdateProjectName?: (projectId: string, name: string) => Promise<unknown>;
  onInviteMember?: (projectId: string, email: string) => Promise<unknown>;
  onRemoveMember?: (projectId: string, memberId: string) => Promise<unknown>;
  onProjectCreated?: (project: Project) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  onClose,
  user,
  onSignInWithGoogle,
  existingProject = null,
  onCreateProject,
  onUpdateProjectName,
  onInviteMember,
  onRemoveMember,
  onProjectCreated,
}) => {
  const [projectName, setProjectName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [invitedEmails, setInvitedEmails] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isManageMode = Boolean(existingProject);
  const currentUserEmail = normalizeEmail(user?.email || '');

  const currentInviteeCount = isManageMode && existingProject
    ? existingProject.members.filter((m) => m.role !== 'manager' && m.status !== 'declined').length
    : invitedEmails.length;
  const isInviteLimitReached = currentInviteeCount >= MAX_PROJECT_INVITEES;

  useEffect(() => {
    if (isOpen) {
      setProjectName(existingProject?.name || '');
      setEmailInput('');
      setInvitedEmails([]);
      setError(null);
      setIsSubmitting(false);
    }
  }, [isOpen, existingProject]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddEmail = async () => {
    const normalized = normalizeEmail(emailInput);
    if (!normalized) return;

    if (!isValidEmail(normalized)) {
      setError('لطفاً یک آدرس جیمیل معتبر وارد کنید (مثلاً name@gmail.com).');
      return;
    }

    if (normalized === currentUserEmail) {
      setError('شما به‌عنوان مدیر پروژه به‌صورت خودکار عضو پروژه هستید.');
      return;
    }

    if (isManageMode && existingProject) {
      if (isInviteLimitReached) {
        setError(`حداکثر می‌توانید تا ${toPersianDigits(MAX_PROJECT_INVITEES)} نفر را به هر پروژه دعوت کنید.`);
        return;
      }

      const alreadyExists = existingProject.members.some(
        (m) => m.email === normalized && m.status !== 'declined'
      );
      if (alreadyExists) {
        setError('این ایمیل قبلاً به پروژه اضافه یا دعوت شده است.');
        return;
      }

      if (!onInviteMember) return;
      setError(null);
      setIsSubmitting(true);
      try {
        await onInviteMember(existingProject.id, normalized);
        setEmailInput('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'خطا در ارسال دعوت‌نامه');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (invitedEmails.length >= MAX_PROJECT_INVITEES) {
      setError(`حداکثر می‌توانید تا ${toPersianDigits(MAX_PROJECT_INVITEES)} نفر را به هر پروژه دعوت کنید.`);
      return;
    }

    if (invitedEmails.includes(normalized)) {
      setError('این ایمیل قبلاً به لیست دعوت اضافه شده است.');
      return;
    }

    setInvitedEmails((prev) => [...prev, normalized]);
    setEmailInput('');
    setError(null);
  };

  const handleRemoveEmail = (email: string) => {
    setInvitedEmails((prev) => prev.filter((item) => item !== email));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isManageMode && existingProject) {
      if (existingProject.role !== 'manager' || !onUpdateProjectName) {
        onClose();
        return;
      }

      const trimmedName = projectName.trim();
      if (!trimmedName) {
        setError('لطفاً نام پروژه را وارد کنید.');
        return;
      }

      if (trimmedName === existingProject.name) {
        onClose();
        return;
      }

      setError(null);
      setIsSubmitting(true);
      try {
        await onUpdateProjectName(existingProject.id, trimmedName);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'خطا در ویرایش نام پروژه');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const trimmedName = projectName.trim();
    if (!trimmedName) {
      setError('لطفاً نام پروژه را وارد کنید.');
      return;
    }

    // If the user typed an email in the input without pressing "+" first, include it automatically
    let finalEmails = [...invitedEmails];
    const pendingEmail = normalizeEmail(emailInput);
    if (pendingEmail) {
      if (!isValidEmail(pendingEmail)) {
        setError('آدرس ایمیل واردشده معتبر نیست.');
        return;
      }
      if (pendingEmail !== currentUserEmail && !finalEmails.includes(pendingEmail)) {
        if (finalEmails.length >= MAX_PROJECT_INVITEES) {
          setError(`حداکثر می‌توانید تا ${toPersianDigits(MAX_PROJECT_INVITEES)} نفر را به هر پروژه دعوت کنید.`);
          return;
        }
        finalEmails.push(pendingEmail);
      }
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const created = await onCreateProject(trimmedName, finalEmails);
      onProjectCreated?.(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ایجاد پروژه');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-m3-surface-container rounded-3xl border border-m3-outline-variant/30 shadow-m3-3 overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-m3-outline-variant/20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center">
              {isManageMode ? <Users className="w-5 h-5" /> : <FolderPlus className="w-5 h-5" />}
            </div>
            <div>
              <h3 id="project-modal-title" className="text-base font-bold text-m3-on-surface">
                {isManageMode
                  ? existingProject?.role === 'manager'
                    ? `ویرایش پروژه «${existingProject?.name}»`
                    : `اعضای پروژه «${existingProject?.name}»`
                  : 'افزودن پروژه تیمی جدید'}
              </h3>
              <p className="text-[11px] text-m3-on-surface-variant">
                {isManageMode
                  ? existingProject?.role === 'manager'
                    ? 'ویرایش نام پروژه، مدیریت اعضا و دعوت هم‌تیمی جدید با جیمیل'
                    : 'مشاهده اعضای این پروژه'
                  : 'پروژه بسازید و هم‌تیمی‌ها را با جیمیل دعوت کنید'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-m3-on-surface-variant hover:bg-m3-surface-container-highest transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!user ? (
          <div className="p-6 flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-m3-primary-container/60 text-m3-primary flex items-center justify-center">
              <LogIn className="w-7 h-7" />
            </div>
            <p className="text-sm font-bold text-m3-on-surface">
              برای ساخت پروژه تیمی وارد حساب گوگل شوید
            </p>
            <p className="text-xs text-m3-on-surface-variant leading-relaxed">
              پروژه‌های تیمی و دعوت هم‌تیمی‌ها از طریق جیمیل با حساب گوگل شما همگام‌سازی می‌شوند.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignInWithGoogle();
              }}
              className="mt-2 flex items-center gap-2 px-5 py-2.5 rounded-full bg-m3-primary text-m3-on-primary text-xs font-bold hover:opacity-90 active:scale-95 transition-all shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>ورود با حساب گوگل</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4 overflow-y-auto">
            {/* Project Name (create mode or manager edit mode) */}
            {(!isManageMode || existingProject?.role === 'manager') && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="project-name-input"
                  className="text-xs font-bold text-m3-on-surface"
                >
                  نام پروژه
                </label>
                <input
                  id="project-name-input"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="مثلاً: طراحی سایت، کمپین فروش، تیم محصول..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/30 text-sm text-m3-on-surface placeholder-m3-on-surface-variant/60 focus:border-m3-primary focus:ring-1 focus:ring-m3-primary outline-none"
                  autoFocus={!isManageMode}
                />
              </div>
            )}

            {/* Manager badge */}
            {!isManageMode && (
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-m3-primary-container/35 border border-m3-primary/20 text-xs text-m3-on-surface">
                <Crown className="w-4 h-4 text-m3-primary flex-shrink-0" />
                <span>
                  شما ({currentUserEmail}) به‌صورت پیش‌فرض{' '}
                  <strong className="font-bold text-m3-primary">مدیر پروژه</strong> خواهید بود.
                </span>
              </div>
            )}

            {/* Invite teammates by Gmail */}
            {(!isManageMode || existingProject?.role === 'manager') && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="project-member-email"
                    className="text-xs font-bold text-m3-on-surface"
                  >
                    افراد پروژه (دعوت با جیمیل)
                  </label>
                  <span
                    className={`text-[11px] font-bold ${
                      isInviteLimitReached ? 'text-amber-600 dark:text-amber-400' : 'text-m3-on-surface-variant'
                    }`}
                  >
                    {toPersianDigits(currentInviteeCount)} از {toPersianDigits(MAX_PROJECT_INVITEES)} نفر
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      id="project-member-email"
                      type="email"
                      dir="ltr"
                      value={emailInput}
                      disabled={isSubmitting || isInviteLimitReached}
                      onChange={(e) => setEmailInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddEmail();
                        }
                      }}
                      placeholder={
                        isInviteLimitReached ? 'ظرفیت ۵ نفر تکمیل شد' : 'teammate@gmail.com'
                      }
                      className="w-full pl-3.5 pr-9 py-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/30 text-xs text-m3-on-surface placeholder-m3-on-surface-variant/60 focus:border-m3-primary focus:ring-1 focus:ring-m3-primary outline-none text-left disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                    <Mail className="w-4 h-4 text-m3-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddEmail}
                    disabled={isSubmitting || isInviteLimitReached}
                    className="flex items-center gap-1 px-3.5 py-2.5 rounded-2xl bg-m3-secondary-container text-m3-on-secondary-container hover:opacity-90 active:scale-95 text-xs font-bold transition-all flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-4 h-4" />
                    <span>دعوت</span>
                  </button>
                </div>
                <p className="text-[11px] text-m3-on-surface-variant">
                  {isInviteLimitReached
                    ? `به حداکثر ظرفیت دعوت (${toPersianDigits(MAX_PROJECT_INVITEES)} نفر) رسیده‌اید.`
                    : `تا ${toPersianDigits(MAX_PROJECT_INVITEES)} هم‌تیمی می‌توانید دعوت کنید؛ فرد دعوت‌شده در صفحه کارام خود پاپ‌آپ دعوت را می‌بیند.`}
                </p>
              </div>
            )}

            {/* Create mode: pending emails chips */}
            {!isManageMode && invitedEmails.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-m3-on-surface-variant">
                  هم‌تیمی‌های آماده دعوت ({invitedEmails.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {invitedEmails.map((email) => (
                    <span
                      key={email}
                      dir="ltr"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/30 text-xs text-m3-on-surface"
                    >
                      <span>{email}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveEmail(email)}
                        className="text-m3-on-surface-variant hover:text-m3-error transition-colors"
                        aria-label={`حذف ${email}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Manage mode: existing members list */}
            {isManageMode && existingProject && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-bold text-m3-on-surface">
                  لیست اعضا ({existingProject.members.length})
                </span>
                <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto">
                  {existingProject.members.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-m3-surface-container-low border border-m3-outline-variant/20"
                    >
                      <span dir="ltr" className="text-xs font-medium text-m3-on-surface truncate">
                        {member.email}
                      </span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {member.role === 'manager' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container text-[10px] font-bold">
                            <Crown className="w-3 h-3" />
                            <span>مدیر</span>
                          </span>
                        ) : member.status === 'accepted' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>عضو</span>
                          </span>
                        ) : member.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            <Clock className="w-3 h-3" />
                            <span>در انتظار تایید</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 text-[10px] font-bold">
                            <XCircle className="w-3 h-3" />
                            <span>رد شده</span>
                          </span>
                        )}
                        {existingProject.role === 'manager' &&
                          member.role !== 'manager' &&
                          onRemoveMember && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={async () => {
                                setError(null);
                                setIsSubmitting(true);
                                try {
                                  await onRemoveMember(existingProject.id, member.id);
                                } catch (err) {
                                  setError(
                                    err instanceof Error ? err.message : 'خطا در حذف عضو'
                                  );
                                } finally {
                                  setIsSubmitting(false);
                                }
                              }}
                              className="p-1 rounded-full text-m3-on-surface-variant hover:text-m3-error hover:bg-m3-error-container/40 transition-colors disabled:opacity-50"
                              title="حذف عضو"
                              aria-label={`حذف ${member.email}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-m3-error-container text-m3-on-error-container text-xs font-medium">
                {error}
              </div>
            )}

            {/* Footer actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-m3-outline-variant/20">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-xs font-bold text-m3-on-surface-variant hover:bg-m3-surface-container-high transition-colors"
              >
                {isManageMode && existingProject?.role !== 'manager' ? 'بستن' : 'انصراف'}
              </button>
              {(!isManageMode || existingProject?.role === 'manager') && (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-m3-primary text-m3-on-primary hover:opacity-90 active:scale-95 text-xs font-bold transition-all shadow-sm disabled:opacity-50"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? 'در حال ذخیره...'
                      : isManageMode
                      ? 'ذخیره تغییرات'
                      : 'ایجاد پروژه'}
                  </span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
