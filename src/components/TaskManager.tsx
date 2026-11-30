import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Search,
  CheckCircle2,
  Layers,
  Inbox,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  History,
} from 'lucide-react';
import { Task, TaskPriority, TaskCategory, TaskRecurrence, JalaliDate, CategoryItem } from '../types';
import { DEFAULT_CATEGORIES } from '../utils/categories';
import { TaskItem } from './TaskItem';
import { TaskModal } from './TaskModal';
import { TaskExportModal } from './TaskExportModal';
import { HabitDeleteModal } from './HabitDeleteModal';
import { ExportIcon } from './ExportIcon';
import { M3Select } from './M3Select';
import {
  toPersianDigits,
  formatJalaliDateISO,
  getJalaliMonthDays,
  getPrevJalaliMonth,
  getNextJalaliMonth,
  JALALI_MONTH_NAMES,
  getTodayJalali,
  formatJalaliDateText,
  parseJalaliDateString,
  addDaysToJalali,
} from '../utils/jalali';

interface TaskManagerProps {
  tasks: Task[];
  categories?: CategoryItem[];
  onAddCategory?: (category: CategoryItem) => void;
  selectedDate: JalaliDate;
  onSelectDate: (date: JalaliDate) => void;
  todayProgress: number;
  todayCompletedCount: number;
  todayTotalCount: number;
  is24Hour?: boolean;
  onAddTask: (task: {
    title: string;
    description?: string;
    dueDate?: string;
    reminderTime?: string;
    priority?: TaskPriority;
    category?: TaskCategory;
    recurrence?: TaskRecurrence;
  }) => void;
  onUpdateTask: (id: string, updates: Partial<Task>) => void;
  onDeleteTask: (id: string) => Task | undefined;
  onDeleteHabitSeries: (task: Task) => Task[];
  onRestoreTask: (task: Task) => void;
  onRestoreTasks: (tasks: Task[]) => void;
  onToggleTask: (id: string) => void;
}

export const TaskManager: React.FC<TaskManagerProps> = ({
  tasks,
  categories = DEFAULT_CATEGORIES,
  onAddCategory,
  selectedDate,
  onSelectDate,
  todayProgress,
  todayCompletedCount,
  todayTotalCount,
  is24Hour = false,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onDeleteHabitSeries,
  onRestoreTask,
  onRestoreTasks,
  onToggleTask,
}) => {
  const [todayISO, setTodayISO] = useState<string>(() =>
    formatJalaliDateISO(getTodayJalali())
  );
  const today = useMemo(() => parseJalaliDateString(todayISO), [todayISO]);
  const yesterdayISO = useMemo(
    () => formatJalaliDateISO(addDaysToJalali(today, -1)),
    [today]
  );

  const yesterdayPendingTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === yesterdayISO && !t.completed),
    [tasks, yesterdayISO]
  );

  const handleMoveYesterdayTasksToToday = () => {
    yesterdayPendingTasks.forEach((task) => {
      onUpdateTask(task.id, { dueDate: todayISO });
    });
  };

  // Keep todayISO updated across midnight rollover and tab visibility changes
  useEffect(() => {
    const syncToday = () => {
      const latest = formatJalaliDateISO(getTodayJalali());
      setTodayISO((prev) => (prev === latest ? prev : latest));
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday();
      }
    };

    const interval = setInterval(syncToday, 60 * 1000);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Active filter tab: 'all' | 'YYYY-MM-DD'
  const [activeDateTab, setActiveDateTab] = useState<string>(() =>
    formatJalaliDateISO(selectedDate || today)
  );

  // Viewed Jalali month in the scrollable day strip
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => ({
    year: (selectedDate || today).year,
    month: (selectedDate || today).month,
  }));

  const monthStripRef = useRef<HTMLDivElement>(null);
  const activeDayRef = useRef<HTMLButtonElement | null>(null);

  // Sync external selectedDate (e.g. chosen from CalendarModal) with activeDateTab & viewMonth
  useEffect(() => {
    if (selectedDate) {
      setActiveDateTab(formatJalaliDateISO(selectedDate));
      setViewMonth({ year: selectedDate.year, month: selectedDate.month });
    }
  }, [selectedDate]);

  // Auto-scroll active day card into view when activeDateTab or viewMonth changes
  useEffect(() => {
    if (activeDayRef.current) {
      activeDayRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeDateTab, viewMonth.year, viewMonth.month]);

  // Status sub-filter: 'all' | 'pending' | 'completed'
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [habitToDelete, setHabitToDelete] = useState<Task | null>(null);

  // Undo Snackbar
  const [lastDeletedItems, setLastDeletedItems] = useState<{
    tasks: Task[];
    label: string;
  } | null>(null);
  const snackbarTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (snackbarTimeoutRef.current) {
        clearTimeout(snackbarTimeoutRef.current);
      }
    };
  }, []);

  // Compute all days of the viewed Jalali month + adjacent month metadata
  const monthDays = useMemo(
    () => getJalaliMonthDays(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month]
  );
  const prevMonthInfo = useMemo(
    () => getPrevJalaliMonth(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month]
  );
  const nextMonthInfo = useMemo(
    () => getNextJalaliMonth(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month]
  );

  const handleSelectPrevMonth = () => {
    setViewMonth(prevMonthInfo);
    const firstDay: JalaliDate = { year: prevMonthInfo.year, month: prevMonthInfo.month, day: 1 };
    setActiveDateTab(formatJalaliDateISO(firstDay));
    onSelectDate(firstDay);
  };

  const handleSelectNextMonth = () => {
    setViewMonth(nextMonthInfo);
    const firstDay: JalaliDate = { year: nextMonthInfo.year, month: nextMonthInfo.month, day: 1 };
    setActiveDateTab(formatJalaliDateISO(firstDay));
    onSelectDate(firstDay);
  };

  // Smooth inertia wheel scrolling (requestAnimationFrame lerp) for the day strip
  useEffect(() => {
    const strip = monthStripRef.current;
    if (!strip) return;

    let targetScrollLeft = strip.scrollLeft;
    let rafId: number | null = null;

    const animateScroll = () => {
      const diff = targetScrollLeft - strip.scrollLeft;
      if (Math.abs(diff) < 0.5) {
        strip.scrollLeft = targetScrollLeft;
        rafId = null;
        return;
      }
      strip.scrollLeft += diff * 0.18;
      rafId = requestAnimationFrame(animateScroll);
    };

    const handleWheel = (e: WheelEvent) => {
      if (strip.scrollWidth <= strip.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        const multiplier =
          e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? strip.clientWidth : 1;
        const delta = e.deltaY * multiplier;

        if (rafId === null) {
          targetScrollLeft = strip.scrollLeft;
        }

        const isRtl = getComputedStyle(strip).direction === 'rtl';
        const maxOffset = strip.scrollWidth - strip.clientWidth;
        const minScroll = isRtl ? -maxOffset : 0;
        const maxScroll = isRtl ? 0 : maxOffset;
        const nextTarget = isRtl ? targetScrollLeft - delta : targetScrollLeft + delta;

        targetScrollLeft = Math.max(minScroll, Math.min(maxScroll, nextTarget));

        if (rafId === null) {
          rafId = requestAnimationFrame(animateScroll);
        }
      }
    };

    strip.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      strip.removeEventListener('wheel', handleWheel);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const showUndoSnackbar = (deletedTasks: Task[], label: string) => {
    if (!deletedTasks.length) return;
    if (snackbarTimeoutRef.current) clearTimeout(snackbarTimeoutRef.current);
    setLastDeletedItems({ tasks: deletedTasks, label });

    snackbarTimeoutRef.current = setTimeout(() => {
      setLastDeletedItems(null);
      snackbarTimeoutRef.current = null;
    }, 5000);
  };

  // Delete with Habit Confirmation & Undo Snackbar
  const handleDelete = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (target && target.recurrence && target.recurrence !== 'none') {
      setHabitToDelete(target);
      return;
    }

    const deleted = onDeleteTask(id);
    if (deleted) {
      showUndoSnackbar([deleted], `کار «${deleted.title}» حذف شد.`);
    }
  };

  const handleConfirmDeleteSingleHabit = () => {
    if (!habitToDelete) return;
    const deleted = onDeleteTask(habitToDelete.id);
    if (deleted) {
      showUndoSnackbar([deleted], `عادت «${deleted.title}» برای این روز حذف شد.`);
    }
    setHabitToDelete(null);
  };

  const handleConfirmDeleteAllHabit = () => {
    if (!habitToDelete) return;
    const title = habitToDelete.title;
    const deletedList = onDeleteHabitSeries(habitToDelete);
    if (deletedList.length > 0) {
      showUndoSnackbar(deletedList, `کل روزهای عادت «${title}» حذف شد.`);
    }
    setHabitToDelete(null);
  };

  const handleUndo = () => {
    if (lastDeletedItems) {
      if (lastDeletedItems.tasks.length === 1) {
        onRestoreTask(lastDeletedItems.tasks[0]);
      } else {
        onRestoreTasks(lastDeletedItems.tasks);
      }
      setLastDeletedItems(null);
      if (snackbarTimeoutRef.current) {
        clearTimeout(snackbarTimeoutRef.current);
        snackbarTimeoutRef.current = null;
      }
    }
  };

  const handleOpenNewModal = () => {
    setEditingTask(null);
    setIsModalOpen(true);
  };

  const handleEdit = (task: Task) => {
    setEditingTask(task);
    setIsModalOpen(true);
  };

  const handleSaveModal = (data: {
    title: string;
    description?: string;
    dueDate: string;
    reminderTime?: string;
    priority: TaskPriority;
    category: TaskCategory;
    recurrence: TaskRecurrence;
  }) => {
    if (editingTask) {
      onUpdateTask(editingTask.id, data);
    } else {
      onAddTask(data);
    }
  };

  // Filter & Sort Tasks:
  // - Completed tasks automatically sink to the bottom
  // - Uncompleted tasks sorted by scheduled execution time ascending
  const filteredTasks = useMemo(() => {
    const list = tasks.filter((task) => {
      if (activeDateTab !== 'all' && task.dueDate !== activeDateTab) {
        return false;
      }

      if (statusFilter === 'pending' && task.completed) return false;
      if (statusFilter === 'completed' && !task.completed) return false;

      if (filterPriority !== 'all' && task.priority !== filterPriority) return false;
      if (filterCategory !== 'all' && task.category !== filterCategory) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTitle = task.title.toLowerCase().includes(q);
        const matchDesc = task.description?.toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }

      return true;
    });

    const priorityWeight: Record<TaskPriority, number> = {
      high: 3,
      medium: 2,
      low: 1,
    };

    return list.sort((a, b) => {
      if (a.completed !== b.completed) {
        return a.completed ? 1 : -1;
      }

      if (activeDateTab === 'all' && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }

      const aTime = a.reminderTime?.trim();
      const bTime = b.reminderTime?.trim();

      if (aTime && bTime) {
        const timeDiff = aTime.localeCompare(bTime);
        if (timeDiff !== 0) return timeDiff;
      } else if (aTime && !bTime) {
        return -1;
      } else if (!aTime && bTime) {
        return 1;
      }

      const prioDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
      if (prioDiff !== 0) return prioDiff;

      return b.createdAt - a.createdAt;
    });
  }, [
    tasks,
    activeDateTab,
    statusFilter,
    filterPriority,
    filterCategory,
    searchQuery,
  ]);

  // Current active date title
  const activeDateTitle = useMemo(() => {
    if (activeDateTab === 'all') return 'تمام کارهای ثبت‌شده';
    if (activeDateTab === todayISO) return 'کارهای امروز';
    const dayItem = monthDays.find((d) => d.iso === activeDateTab);
    if (dayItem) {
      return `کارهای ${dayItem.name} (${formatJalaliDateText(dayItem.date, false)})`;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(activeDateTab)) {
      const parsed = parseJalaliDateString(activeDateTab);
      return `کارهای ${formatJalaliDateText(parsed, true)}`;
    }
    return 'کارهای تاریخ انتخابی';
  }, [activeDateTab, todayISO, monthDays]);

  return (
    <div className="w-full bg-m3-surface-container rounded-3xl p-5 md:p-6 border border-m3-outline-variant/30 shadow-sm flex flex-col gap-5 relative">
      {/* SECTION 1: Top Header (Progress Bar & Title & Add Button) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-m3-outline-variant/20">
        <div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-m3-primary" />
            <h2 className="text-lg md:text-xl font-bold text-m3-on-surface">
              مدیریت کارهای روزانه
            </h2>
          </div>
          <p className="text-xs text-m3-on-surface-variant mt-0.5">
            {todayTotalCount > 0
              ? `${toPersianDigits(todayCompletedCount)} از ${toPersianDigits(todayTotalCount)} کار امروز تکمیل شده است`
              : 'کارهای امروز خود را برنامه‌ریزی کنید'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* M3 Linear Progress Bar for Today */}
          <div className="flex items-center gap-2.5 w-36 sm:w-44">
            <div className="w-full bg-m3-surface-container-highest rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-m3-primary h-2.5 rounded-full transition-all duration-500 ease-out"
                style={{ width: `${todayProgress}%` }}
              />
            </div>
            <span className="text-xs font-bold text-m3-primary flex-shrink-0 min-w-[28px] text-left">
              {toPersianDigits(todayProgress)}٪
            </span>
          </div>

          {/* Prominent Add Task Popup Button */}
          <button
            onClick={handleOpenNewModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-m3-primary text-m3-on-primary hover:opacity-90 active:scale-95 text-xs font-bold transition-all shadow-sm flex-shrink-0"
            title="افزودن تسک جدید (پاپ‌آپ)"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>تسک جدید</span>
          </button>

          {/* Excel Export Button (Icon-only with duotone export icon, Placed AFTER New Task button) */}
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="w-10 h-10 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest text-m3-on-surface border border-m3-outline-variant/30 hover:border-m3-outline-variant/60 flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 shadow-2xs flex-shrink-0"
            title="خروجی اکسل تسک‌ها"
            aria-label="خروجی اکسل تسک‌ها"
          >
            <ExportIcon className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* SECTION 2: Scrollable Full Month Day Columns with Prev/Next Month */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 min-w-0">
            {JALALI_MONTH_NAMES.map((monthName, idx) => {
              const monthNum = idx + 1;
              const isCurrentView = viewMonth.month === monthNum;
              return (
                <button
                  key={monthName}
                  type="button"
                  onClick={() => {
                    const nextView = { year: viewMonth.year, month: monthNum };
                    setViewMonth(nextView);
                    const targetDate: JalaliDate =
                      monthNum === today.month && viewMonth.year === today.year
                        ? today
                        : { year: viewMonth.year, month: monthNum, day: 1 };
                    setActiveDateTab(formatJalaliDateISO(targetDate));
                    onSelectDate(targetDate);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] transition-all whitespace-nowrap flex-shrink-0 ${
                    isCurrentView
                      ? 'bg-m3-primary-container text-m3-on-primary-container font-bold shadow-2xs'
                      : 'text-m3-on-surface-variant hover:bg-m3-surface-container-high hover:text-m3-on-surface font-medium'
                  }`}
                >
                  {monthName}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {activeDateTab !== todayISO && (
              <button
                type="button"
                onClick={() => {
                  const latestToday = getTodayJalali();
                  setViewMonth({ year: latestToday.year, month: latestToday.month });
                  setActiveDateTab(formatJalaliDateISO(latestToday));
                  onSelectDate(latestToday);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all bg-m3-primary-container text-m3-on-primary-container hover:opacity-90 border border-m3-primary/30 shadow-2xs animate-fadeIn flex-shrink-0"
                title="بازگشت به تاریخ امروز"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>امروز</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveDateTab('all')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border flex-shrink-0 ${
                activeDateTab === 'all'
                  ? 'bg-m3-primary text-m3-on-primary border-m3-primary shadow-2xs'
                  : 'bg-m3-surface-container-lowest border-m3-outline-variant/30 text-m3-on-surface-variant hover:bg-m3-surface-container-high hover:text-m3-on-surface'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>همه کارها</span>
            </button>
          </div>
        </div>

        <div
          ref={monthStripRef}
          className="w-full overflow-x-auto overflow-y-hidden pb-1 pt-1 no-scrollbar"
        >
          <div className="flex items-stretch gap-2 md:gap-2.5 w-max">
            {/* COLUMN START: Previous Month */}
            <button
              type="button"
              onClick={handleSelectPrevMonth}
              className="w-[82px] sm:w-[88px] flex-shrink-0 h-[116px] rounded-[24px] border border-m3-outline-variant/30 bg-m3-surface-container-low hover:bg-m3-surface-container-high text-m3-on-surface transition-all m3-state-layer flex flex-col items-center justify-center gap-1.5 p-2 text-center"
              title={`رفتن به ماه قبل (${JALALI_MONTH_NAMES[prevMonthInfo.month - 1]})`}
            >
              <div className="w-8 h-8 rounded-full bg-m3-primary-container/60 text-m3-primary flex items-center justify-center">
                <ChevronRight className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold whitespace-nowrap">ماه قبل</span>
              <span className="text-[10px] text-m3-on-surface-variant whitespace-nowrap">
                {JALALI_MONTH_NAMES[prevMonthInfo.month - 1]}
              </span>
            </button>

            {/* ALL DAYS OF THE CURRENT VIEWED MONTH */}
            {monthDays.map((dayItem) => {
              const isSelected = activeDateTab === dayItem.iso;

              let cardClass =
                'bg-m3-surface-container-lowest border-m3-outline-variant/30 text-m3-on-surface hover:bg-m3-surface-container-high';

              if (isSelected) {
                cardClass =
                  'bg-m3-primary text-m3-on-primary border-m3-primary font-bold shadow-sm';
              } else if (dayItem.isToday) {
                cardClass =
                  'border-2 border-m3-primary text-m3-primary font-bold bg-m3-primary-container/20';
              }

              return (
                <button
                  key={dayItem.iso}
                  ref={isSelected ? activeDayRef : undefined}
                  type="button"
                  onClick={() => {
                    setActiveDateTab(dayItem.iso);
                    onSelectDate(dayItem.date);
                  }}
                  className={`w-[82px] sm:w-[88px] flex-shrink-0 h-[116px] rounded-[24px] border transition-all m3-state-layer flex flex-col items-center justify-center p-2 relative text-center ${cardClass}`}
                >
                  {dayItem.isToday && (
                    <span
                      className={`absolute top-2 left-1/2 -translate-x-1/2 text-[9px] px-2 py-0.5 rounded-full font-bold leading-none ${
                        isSelected
                          ? 'bg-m3-on-primary text-m3-primary'
                          : 'bg-m3-primary text-m3-on-primary'
                      }`}
                    >
                      امروز
                    </span>
                  )}

                  <span className="text-2xl font-black leading-tight tracking-tight font-sans">
                    {dayItem.dayNumberFa}
                  </span>

                  <span className="text-[11px] font-medium opacity-75 leading-none mt-0.5">
                    {dayItem.monthName}
                  </span>

                  <span className="text-xs font-semibold whitespace-nowrap mt-2">
                    {dayItem.name}
                  </span>
                </button>
              );
            })}

            {/* COLUMN END: Next Month */}
            <button
              type="button"
              onClick={handleSelectNextMonth}
              className="w-[82px] sm:w-[88px] flex-shrink-0 h-[116px] rounded-[24px] border border-m3-outline-variant/30 bg-m3-surface-container-low hover:bg-m3-surface-container-high text-m3-on-surface transition-all m3-state-layer flex flex-col items-center justify-center gap-1.5 p-2 text-center"
              title={`رفتن به ماه بعد (${JALALI_MONTH_NAMES[nextMonthInfo.month - 1]})`}
            >
              <div className="w-8 h-8 rounded-full bg-m3-primary-container/60 text-m3-primary flex items-center justify-center">
                <ChevronLeft className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold whitespace-nowrap">ماه بعد</span>
              <span className="text-[10px] text-m3-on-surface-variant whitespace-nowrap">
                {JALALI_MONTH_NAMES[nextMonthInfo.month - 1]}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: Filters, Search, and Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center flex-wrap gap-2">
          <span className="text-xs font-bold text-m3-on-surface">
            {activeDateTitle} ({toPersianDigits(filteredTasks.length)})
          </span>

          <div className="flex items-center gap-1 bg-m3-surface-container-high p-0.5 rounded-xl">
            <button
              onClick={() => setStatusFilter('all')}
              className={`text-xs px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'all'
                  ? 'bg-m3-surface-container-lowest text-m3-on-surface font-semibold shadow-2xs'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
              }`}
            >
              همه
            </button>
            <button
              onClick={() => setStatusFilter('pending')}
              className={`text-xs px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'pending'
                  ? 'bg-m3-surface-container-lowest text-m3-on-surface font-semibold shadow-2xs'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
              }`}
            >
              در انتظار
            </button>
            <button
              onClick={() => setStatusFilter('completed')}
              className={`text-xs px-2.5 py-1 rounded-lg transition-all ${
                statusFilter === 'completed'
                  ? 'bg-m3-surface-container-lowest text-m3-on-surface font-semibold shadow-2xs'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
              }`}
            >
              انجام‌شده
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در تسک‌ها..."
              className="w-36 sm:w-48 pr-8 pl-3 py-1.5 rounded-xl bg-m3-surface-container-high border-none text-xs text-m3-on-surface placeholder-m3-on-surface-variant/70 focus:ring-1 focus:ring-m3-primary outline-none"
            />
            <Search className="w-3.5 h-3.5 text-m3-on-surface-variant absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <M3Select
            value={filterPriority}
            onChange={setFilterPriority}
            ariaLabel="فیلتر بر اساس اولویت"
            options={[
              { value: 'all', label: 'همه اولویت‌ها' },
              { value: 'high', label: 'فقط فوری' },
              { value: 'medium', label: 'متوسط' },
              { value: 'low', label: 'عادی' },
            ]}
          />

          <M3Select
            value={
              filterCategory === 'all' || categories.some((c) => c.id === filterCategory)
                ? filterCategory
                : 'all'
            }
            onChange={setFilterCategory}
            ariaLabel="فیلتر بر اساس دسته‌بندی"
            options={[
              { value: 'all', label: 'دسته‌ها' },
              ...categories.map((c) => ({ value: c.id, label: c.label })),
            ]}
          />
        </div>
      </div>

      {/* Yesterday Incomplete Tasks Notification */}
      {activeDateTab === todayISO && yesterdayPendingTasks.length > 0 && (
        <div className="mb-3 flex items-center justify-between gap-3 flex-wrap px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-m3-on-surface animate-fadeIn">
          <div className="flex items-center gap-2 text-xs font-medium">
            <History className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
            <span>
              از دیروز{' '}
              <strong className="font-bold text-amber-700 dark:text-amber-300">
                {toPersianDigits(yesterdayPendingTasks.length)}
              </strong>{' '}
              تسک انجام نشده دارید.
            </span>
          </div>
          <button
            type="button"
            onClick={handleMoveYesterdayTasksToToday}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors shadow-2xs"
          >
            انتقال به امروز
          </button>
        </div>
      )}

      {/* SECTION 4: Task List */}
      <div className="space-y-2.5">
        {filteredTasks.length > 0 ? (
          filteredTasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              categories={categories}
              onToggle={onToggleTask}
              onDelete={handleDelete}
              onEdit={handleEdit}
            />
          ))
        ) : (
          <div className="flex flex-col items-center justify-center py-14 text-center text-m3-on-surface-variant/70">
            <div className="w-16 h-16 rounded-full bg-m3-surface-container-high flex items-center justify-center mb-3">
              <Inbox className="w-8 h-8 opacity-60" />
            </div>
            <p className="text-sm font-semibold text-m3-on-surface">
              هیچ کاری در این بخش وجود ندارد!
            </p>
            <p className="text-xs mt-1 text-m3-on-surface-variant">
              برای افزودن کار روزانه جدید، دکمه «تسک جدید» در بالا را بزنید.
            </p>
            <button
              onClick={handleOpenNewModal}
              className="mt-3 text-xs font-bold text-m3-primary hover:underline flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن اولین کار</span>
            </button>
          </div>
        )}
      </div>

      {/* Snackbar / Undo Notification */}
      {lastDeletedItems && (
        <div
          role="status"
          aria-live="polite"
          className="absolute bottom-4 left-4 right-4 z-40 bg-m3-on-surface text-m3-surface px-4 py-3 rounded-2xl shadow-m3-3 flex items-center justify-between gap-3 animate-slideUp"
        >
          <span className="text-xs font-medium truncate">
            {lastDeletedItems.label}
          </span>
          <button
            onClick={handleUndo}
            className="text-xs font-bold text-m3-primary hover:underline flex-shrink-0"
          >
            بازگردانی (Undo)
          </button>
        </div>
      )}

      {/* Modal for Adding / Editing Task (POPUP) */}
      <TaskModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveModal}
        initialTask={editingTask}
        defaultDate={selectedDate || today}
        is24Hour={is24Hour}
        categories={categories}
        onAddCategory={onAddCategory}
      />

      {/* Modal for Monthly Excel Export (POPUP) */}
      <TaskExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        tasks={tasks}
      />

      {/* Modal for Habit Delete Scope Confirmation */}
      <HabitDeleteModal
        task={habitToDelete}
        onClose={() => setHabitToDelete(null)}
        onDeleteSingle={handleConfirmDeleteSingleHabit}
        onDeleteAll={handleConfirmDeleteAllHabit}
      />
    </div>
  );
};
