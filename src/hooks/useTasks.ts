import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Task, TaskPriority, TaskCategory, TaskRecurrence } from '../types';
import { useChromeStorage } from './useChromeStorage';
import {
  formatJalaliDateISO,
  getTodayJalali,
  parseJalaliDateString,
  addDaysToJalali,
  addMonthsToJalali,
} from '../utils/jalali';

const DEFAULT_TASKS: Task[] = [
  {
    id: 'seed-task-1',
    title: 'خوش‌آمدید به کارام! 🎉',
    description: 'اینجا کارهای روزانه و اهداف خود را ثبت و پیگیری کنید.',
    dueDate: formatJalaliDateISO(getTodayJalali()),
    priority: 'high',
    category: 'personal',
    completed: false,
    createdAt: Date.now() - 3600000,
  },
  {
    id: 'seed-task-2',
    title: 'برنامه‌ریزی اولویت‌های کاری امروز',
    description: 'تسکی جدید اضافه کنید یا روی تقویم روزهای دیگر را انتخاب نمایید.',
    dueDate: formatJalaliDateISO(getTodayJalali()),
    priority: 'medium',
    category: 'work',
    completed: true,
    createdAt: Date.now() - 7200000,
  },
  {
    id: 'seed-task-3',
    title: 'تنظیم یادآور و تم رنگی Material You',
    description: 'از آیکون چرخ‌دنده بالا تم روشن/تاریک و رنگ دلخواه خود را تنظیم کنید.',
    dueDate: formatJalaliDateISO(getTodayJalali()),
    priority: 'low',
    category: 'learning',
    completed: false,
    createdAt: Date.now() - 10800000,
  },
];

const HABIT_HORIZON: Record<Exclude<TaskRecurrence, 'none'>, number> = {
  daily: 30,   // Today + next 29 days
  weekly: 12,  // Next 12 weeks
  monthly: 12, // Next 12 months
};

function getHabitDateAtStep(
  baseISO: string,
  recurrence: Exclude<TaskRecurrence, 'none'>,
  step: number
): string {
  const base = parseJalaliDateString(baseISO);
  if (recurrence === 'daily') {
    return formatJalaliDateISO(addDaysToJalali(base, step));
  }
  if (recurrence === 'weekly') {
    return formatJalaliDateISO(addDaysToJalali(base, step * 7));
  }
  return formatJalaliDateISO(addMonthsToJalali(base, step));
}

function generateFutureHabitTasks(
  anchor: Task,
  existingTasks: Task[]
): Task[] {
  if (!anchor.recurrence || anchor.recurrence === 'none') return [];
  const recurrence = anchor.recurrence;
  const seriesId = anchor.habitSeriesId || anchor.id;
  const totalSteps = HABIT_HORIZON[recurrence];

  const existingDates = new Set(
    existingTasks
      .filter(
        (t) =>
          (t.habitSeriesId && t.habitSeriesId === seriesId) ||
          (t.title === anchor.title && t.recurrence === recurrence)
      )
      .map((t) => t.dueDate)
  );
  existingDates.add(anchor.dueDate);

  const generated: Task[] = [];
  const now = Date.now();

  for (let step = 1; step < totalSteps; step++) {
    const dueDate = getHabitDateAtStep(anchor.dueDate, recurrence, step);
    if (existingDates.has(dueDate)) continue;
    existingDates.add(dueDate);

    generated.push({
      id: `task-${now}-${step}-${Math.random().toString(36).substring(2, 7)}`,
      title: anchor.title,
      description: anchor.description,
      dueDate,
      reminderTime: anchor.reminderTime,
      priority: anchor.priority,
      category: anchor.category,
      recurrence,
      habitSeriesId: seriesId,
      completed: false,
      createdAt: now,
    });
  }

  return generated;
}

export function useTasks() {
  const [tasks, setTasks, isLoaded] = useChromeStorage<Task[]>('tasks', DEFAULT_TASKS);
  const tasksRef = useRef<Task[]>(tasks);
  tasksRef.current = tasks;

  const [todayISO, setTodayISO] = useState<string>(() =>
    formatJalaliDateISO(getTodayJalali())
  );

  // Keep todayISO updated across midnight rollover and when tab becomes visible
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

  const addTask = useCallback(
    (data: {
      title: string;
      description?: string;
      dueDate?: string;
      reminderTime?: string;
      priority?: TaskPriority;
      category?: TaskCategory;
      recurrence?: TaskRecurrence;
    }): Task => {
      const recurrence: TaskRecurrence = data.recurrence || 'none';
      const now = Date.now();
      const seriesId =
        recurrence !== 'none'
          ? `habit-${now}-${Math.random().toString(36).substring(2, 6)}`
          : undefined;

      const newTask: Task = {
        id: `task-${now}-${Math.random().toString(36).substring(2, 7)}`,
        title: data.title.trim(),
        description: data.description?.trim() || undefined,
        dueDate: data.dueDate || todayISO,
        reminderTime: data.reminderTime || undefined,
        priority: data.priority || 'medium',
        category: data.category || 'personal',
        ...(seriesId ? { recurrence, habitSeriesId: seriesId } : {}),
        completed: false,
        createdAt: now,
      };

      setTasks((prev) => {
        if (recurrence === 'none') {
          return [newTask, ...prev];
        }
        const futureTasks = generateFutureHabitTasks(newTask, prev);
        return [newTask, ...futureTasks, ...prev];
      });
      return newTask;
    },
    [setTasks, todayISO]
  );

  const updateTask = useCallback(
    (id: string, updates: Partial<Task>) => {
      setTasks((prev) => {
        const target = prev.find((t) => t.id === id);
        if (!target) return prev;

        const prevRecurrence = target.recurrence || 'none';
        const nextRecurrence = updates.recurrence ?? prevRecurrence;
        const recurrenceChanged = updates.recurrence !== undefined && updates.recurrence !== prevRecurrence;

        const seriesId =
          nextRecurrence !== 'none'
            ? target.habitSeriesId ||
              updates.habitSeriesId ||
              `habit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
            : undefined;

        const updatedTarget: Task = {
          ...target,
          ...updates,
          ...(nextRecurrence === 'none'
            ? { recurrence: undefined, habitSeriesId: undefined }
            : { recurrence: nextRecurrence, habitSeriesId: seriesId }),
        };

        let nextList = prev.map((t) => (t.id === id ? updatedTarget : t));

        // If recurrence changed, clean up future uncompleted occurrences of the old series and regenerate if needed
        if (recurrenceChanged) {
          if (target.habitSeriesId) {
            nextList = nextList.filter(
              (t) =>
                t.id === id ||
                t.habitSeriesId !== target.habitSeriesId ||
                t.completed ||
                t.dueDate <= updatedTarget.dueDate
            );
          }

          if (nextRecurrence !== 'none') {
            const futureTasks = generateFutureHabitTasks(updatedTarget, nextList);
            nextList = [...nextList, ...futureTasks];
          }
        }

        return nextList;
      });
    },
    [setTasks]
  );

  const toggleTask = useCallback(
    (id: string) => {
      setTasks((prev) => {
        const target = prev.find((t) => t.id === id);
        if (!target) return prev;

        const nextCompleted = !target.completed;
        const updated = prev.map((t) =>
          t.id === id ? { ...t, completed: nextCompleted } : t
        );

        // If a recurring habit was just completed, auto-schedule its next occurrence
        if (nextCompleted && target.recurrence && target.recurrence !== 'none') {
          const baseDate = parseJalaliDateString(target.dueDate);
          let nextDate = baseDate;
          if (target.recurrence === 'daily') {
            nextDate = addDaysToJalali(baseDate, 1);
          } else if (target.recurrence === 'weekly') {
            nextDate = addDaysToJalali(baseDate, 7);
          } else if (target.recurrence === 'monthly') {
            nextDate = addMonthsToJalali(baseDate, 1);
          }

          const nextDueISO = formatJalaliDateISO(nextDate);
          const seriesId = target.habitSeriesId || target.id;

          const alreadyScheduled = updated.some(
            (t) =>
              !t.completed &&
              t.dueDate === nextDueISO &&
              ((t.habitSeriesId && t.habitSeriesId === seriesId) ||
                (t.title === target.title && t.recurrence === target.recurrence))
          );

          if (!alreadyScheduled) {
            const nextTask: Task = {
              id: 'task-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
              title: target.title,
              description: target.description,
              dueDate: nextDueISO,
              reminderTime: target.reminderTime,
              priority: target.priority,
              category: target.category,
              recurrence: target.recurrence,
              habitSeriesId: seriesId,
              completed: false,
              createdAt: Date.now(),
            };
            return [nextTask, ...updated];
          }
        }

        return updated;
      });
    },
    [setTasks]
  );

  const deleteTask = useCallback(
    (id: string): Task | undefined => {
      const deleted = tasksRef.current.find((t) => t.id === id);
      if (deleted) {
        setTasks((prev) => prev.filter((t) => t.id !== id));
      }
      return deleted;
    },
    [setTasks]
  );

  const deleteHabitSeries = useCallback(
    (target: Task): Task[] => {
      const matchesSeries = (t: Task) =>
        target.habitSeriesId
          ? t.habitSeriesId === target.habitSeriesId
          : t.id === target.id ||
            (t.title === target.title && t.recurrence === target.recurrence);

      const deletedList = tasksRef.current.filter(matchesSeries);
      if (deletedList.length > 0) {
        const deletedIds = new Set(deletedList.map((t) => t.id));
        setTasks((prev) => prev.filter((t) => !deletedIds.has(t.id)));
      }
      return deletedList;
    },
    [setTasks]
  );

  const restoreTask = useCallback(
    (task: Task) => {
      setTasks((prev) => {
        if (prev.some((t) => t.id === task.id)) return prev;
        return [task, ...prev];
      });
    },
    [setTasks]
  );

  const restoreTasks = useCallback(
    (tasksToRestore: Task[]) => {
      if (!tasksToRestore.length) return;
      setTasks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const unique = tasksToRestore.filter((t) => !existingIds.has(t.id));
        return unique.length > 0 ? [...unique, ...prev] : prev;
      });
    },
    [setTasks]
  );

  // Computations for today
  const todayTasks = useMemo(() => {
    return tasks.filter((t) => t.dueDate === todayISO);
  }, [tasks, todayISO]);

  const todayCompletedTasks = useMemo(() => {
    return todayTasks.filter((t) => t.completed);
  }, [todayTasks]);

  const todayPendingTasks = useMemo(() => {
    return todayTasks.filter((t) => !t.completed);
  }, [todayTasks]);

  const todayProgress = useMemo(() => {
    if (todayTasks.length === 0) return 0;
    return Math.round((todayCompletedTasks.length / todayTasks.length) * 100);
  }, [todayTasks.length, todayCompletedTasks.length]);

  // Calendar dates with tasks
  const tasksDatesSet = useMemo(() => {
    const dates = new Set<string>();
    tasks.forEach((t) => {
      if (t.dueDate) dates.add(t.dueDate);
    });
    return dates;
  }, [tasks]);

  const getTasksCountForDate = useCallback(
    (jalaliISO: string) => {
      return tasks.filter((t) => t.dueDate === jalaliISO).length;
    },
    [tasks]
  );

  return {
    tasks,
    setTasks,
    isLoaded,
    todayISO,
    todayTasks,
    todayCompletedTasks,
    todayPendingTasks,
    todayProgress,
    tasksDatesSet,
    addTask,
    updateTask,
    deleteTask,
    deleteHabitSeries,
    restoreTask,
    restoreTasks,
    toggleTask,
    getTasksCountForDate,
  };
}
