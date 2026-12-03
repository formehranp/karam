import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ClockHeader } from './components/ClockHeader';
import { SearchBar } from './components/SearchBar';
import { QuickLinks } from './components/QuickLinks';
import { TaskManager } from './components/TaskManager';
import { CalendarModal } from './components/CalendarModal';
import { SettingsModal } from './components/SettingsModal';
import { ProjectInvitationModal } from './components/ProjectInvitationModal';
import { useChromeStorage } from './hooks/useChromeStorage';
import { useTasks } from './hooks/useTasks';
import { useProjects } from './hooks/useProjects';
import { UserSettings, JalaliDate, QuickLink, Task, SyncStatus, CategoryItem } from './types';
import { getTodayJalali } from './utils/jalali';
import { DEFAULT_CATEGORIES, MAX_CATEGORIES } from './utils/categories';
import {
  AuthUser,
  getSession,
  onAuthStateChange,
  signInWithGoogle,
  signOut,
} from './services/auth';
import { syncAllWithCloud, pushChangesToCloud } from './services/sync';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_LINKS: QuickLink[] = [
  { id: 'ql-1', title: 'گوگل', url: 'https://google.com' },
  { id: 'ql-2', title: 'یوتیوب', url: 'https://youtube.com' },
  { id: 'ql-3', title: 'گیت‌هاب', url: 'https://github.com' },
  { id: 'ql-4', title: 'دیجی‌کالا', url: 'https://digikala.com' },
  { id: 'ql-5', title: 'جیمیل', url: 'https://mail.google.com' },
  { id: 'ql-6', title: 'چت‌جی‌پی‌تی', url: 'https://chatgpt.com' },
];

const DEFAULT_SETTINGS: UserSettings = {
  themeMode: 'system',
  colorTheme: 'blue',
  clockFormat24: true,
  showSeconds: true,
  showQuickLinks: true,
  userName: '',
  quickLinks: DEFAULT_LINKS,
  categories: DEFAULT_CATEGORIES,
  city: 'tehran',
  showWeather: true,
};

export const App: React.FC = () => {
  const [settings, setSettings, isSettingsLoaded] = useChromeStorage<UserSettings>(
    'user_settings',
    DEFAULT_SETTINGS
  );
  const [settingsUpdatedAt, setSettingsUpdatedAt] = useChromeStorage<number>(
    'user_settings_updated_at',
    0
  );

  const currentSettings: UserSettings = useMemo(
    () => ({
      ...DEFAULT_SETTINGS,
      ...(settings || {}),
      categories:
        settings?.categories && settings.categories.length > 0
          ? settings.categories
          : DEFAULT_CATEGORIES,
    }),
    [settings]
  );

  const [selectedDate, setSelectedDate] = useState<JalaliDate>(() => getTodayJalali());
  const [activeSectionTab, setActiveSectionTab] = useState<string>('daily');
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isApplyingRemoteRef = useRef(false);
  const initialSyncUserRef = useRef<string | null>(null);
  const pushTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedSnapshotRef = useRef<string>('');
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      setIsStandalone(e.matches);
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsStandalone(true);
    };

    mediaQuery.addEventListener('change', handleDisplayModeChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mediaQuery.removeEventListener('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredInstallPrompt(null);
    }
  }, [deferredInstallPrompt]);

  const {
    tasks,
    allTasks,
    setTasks,
    isLoaded: isTasksLoaded,
    todayProgress,
    todayCompletedTasks,
    todayTasks,
    tasksDatesSet,
    addTask,
    updateTask,
    deleteTask,
    deleteHabitSeries,
    restoreTask,
    restoreTasks,
    toggleTask,
    getTasksCountForDate,
  } = useTasks();

  const {
    projects,
    invitations,
    projectTasks,
    createProject,
    updateProjectName,
    inviteMember,
    removeMember,
    acceptInvitation,
    declineInvitation,
    addProjectTask,
    updateProjectTask,
    deleteProjectTask,
    restoreProjectTask,
    toggleProjectTask,
  } = useProjects(user);

  // Apply Theme Mode (Light/Dark/System) and Color Theme to HTML document
  useEffect(() => {
    const root = document.documentElement;

    root.setAttribute('data-theme', currentSettings.colorTheme || 'blue');

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      if (currentSettings.themeMode === 'dark') {
        root.classList.add('dark');
      } else if (currentSettings.themeMode === 'light') {
        root.classList.remove('dark');
      } else {
        if (mediaQuery.matches) {
          root.classList.add('dark');
        } else {
          root.classList.remove('dark');
        }
      }

      // Sync PWA title bar / status bar color with active surface background
      const surfaceRgb = getComputedStyle(root)
        .getPropertyValue('--m3-surface')
        .trim()
        .split(/\s+/)
        .map(Number);
      if (surfaceRgb.length === 3 && surfaceRgb.every((n) => !Number.isNaN(n))) {
        const hex = `#${surfaceRgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
        let metaThemeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        if (!metaThemeColor) {
          metaThemeColor = document.createElement('meta');
          metaThemeColor.name = 'theme-color';
          document.head.appendChild(metaThemeColor);
        }
        metaThemeColor.content = hex;
      }
    };

    applyTheme();

    const listener = () => {
      if (currentSettings.themeMode === 'system') applyTheme();
    };

    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }, [currentSettings.themeMode, currentSettings.colorTheme]);

  const updateSettingsWithTimestamp = useCallback(
    (updater: UserSettings | ((prev: UserSettings) => UserSettings)) => {
      setSettings(updater);
      setSettingsUpdatedAt(Date.now());
    },
    [setSettings, setSettingsUpdatedAt]
  );

  const handleUpdateSettings = (updates: Partial<UserSettings>) => {
    updateSettingsWithTimestamp((prev) => ({ ...prev, ...updates }));
  };

  // Quick Links Handlers
  const handleAddLink = (newLink: QuickLink) => {
    updateSettingsWithTimestamp((prev) => ({
      ...prev,
      quickLinks: [...(prev.quickLinks || []), newLink],
    }));
  };

  const handleRemoveLink = (id: string) => {
    updateSettingsWithTimestamp((prev) => ({
      ...prev,
      quickLinks: (prev.quickLinks || []).filter((l) => l.id !== id),
    }));
  };

  const handleImportAll = (data: { tasks: Task[]; settings: Partial<UserSettings> }) => {
    if (data.tasks) {
      setTasks(data.tasks);
    }
    if (data.settings) {
      updateSettingsWithTimestamp((prev) => ({ ...prev, ...data.settings }));
    }
  };

  // Auth session bootstrap & listener
  useEffect(() => {
    getSession().then((session) => {
      setUser(session?.user ?? null);
    });
    const unsubscribe = onAuthStateChange((session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (!nextUser) {
        initialSyncUserRef.current = null;
        setSyncStatus('idle');
      }
    });
    return unsubscribe;
  }, []);

  const runCloudMerge = useCallback(
    async (userId: string) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }

      setSyncStatus('syncing');
      try {
        const result = await syncAllWithCloud({
          userId,
          localTasks: allTasks,
          localSettings: currentSettings,
          localSettingsUpdatedAt: settingsUpdatedAt,
        });

        isApplyingRemoteRef.current = true;
        lastSyncedSnapshotRef.current = JSON.stringify({
          tasks: result.mergedTasks,
          settings: result.mergedSettings,
        });
        setTasks(result.mergedTasks);
        setSettings(result.mergedSettings);
        setSettingsUpdatedAt(result.settingsUpdatedAt);
        setLastSyncedAt(result.syncedAt);
        setSyncStatus('synced');
        setAuthError(null);

        setTimeout(() => {
          isApplyingRemoteRef.current = false;
        }, 50);
      } catch (err) {
        console.warn('Cloud merge failed:', err);
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      }
    },
    [allTasks, currentSettings, settingsUpdatedAt, setTasks, setSettings, setSettingsUpdatedAt]
  );

  // Run non-destructive merge once when user logs in and local storage finishes loading
  useEffect(() => {
    if (!user || !isTasksLoaded || !isSettingsLoaded) return;
    if (initialSyncUserRef.current === user.id) return;
    initialSyncUserRef.current = user.id;
    runCloudMerge(user.id);
  }, [user, isTasksLoaded, isSettingsLoaded, runCloudMerge]);

  // Debounced (2s) push to Supabase ONLY when tasks or settings actually change
  useEffect(() => {
    if (!user || !isTasksLoaded || !isSettingsLoaded) return;
    if (initialSyncUserRef.current !== user.id) return;
    if (isApplyingRemoteRef.current) return;

    const currentSnapshot = JSON.stringify({
      tasks: allTasks,
      settings: currentSettings,
    });
    if (currentSnapshot === lastSyncedSnapshotRef.current) {
      return;
    }

    if (pushTimeoutRef.current) {
      clearTimeout(pushTimeoutRef.current);
    }

    pushTimeoutRef.current = setTimeout(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      try {
        const syncedAt = await pushChangesToCloud({
          userId: user.id,
          tasks: allTasks,
          settings: currentSettings,
          settingsUpdatedAt,
        });
        lastSyncedSnapshotRef.current = currentSnapshot;
        setLastSyncedAt(syncedAt);
        setSyncStatus('synced');
      } catch (err) {
        console.warn('Debounced cloud push failed:', err);
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      }
    }, 2000);

    return () => {
      if (pushTimeoutRef.current) {
        clearTimeout(pushTimeoutRef.current);
      }
    };
  }, [user, isTasksLoaded, isSettingsLoaded, allTasks, currentSettings, settingsUpdatedAt]);

  // Re-sync automatically when internet connection is restored
  useEffect(() => {
    if (!user) return;
    const handleOnline = () => {
      runCloudMerge(user.id);
    };
    const handleOffline = () => {
      setSyncStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [user, runCloudMerge]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setIsAuthLoading(true);
    const { session, error } = await signInWithGoogle();
    setIsAuthLoading(false);
    if (error) {
      setAuthError(error.message);
      setIsSettingsOpen(true);
      return;
    }
    if (session?.user) {
      setUser(session.user);
    }
  };

  const handleSignOut = async (clearLocalTasks: boolean) => {
    setIsAuthLoading(true);
    if (pushTimeoutRef.current) {
      clearTimeout(pushTimeoutRef.current);
    }
    await signOut();
    setUser(null);
    initialSyncUserRef.current = null;
    setSyncStatus('idle');
    setLastSyncedAt(null);
    if (clearLocalTasks) {
      setTasks([]);
    }
    setIsAuthLoading(false);
  };

  return (
    <div className="min-h-screen bg-m3-surface text-m3-on-surface flex flex-col justify-between selection:bg-m3-primary/20 selection:text-m3-primary font-sans transition-colors duration-300">
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4">
        {/* Header: Live Clock, Iran Time, Greeting & Controls (Calendar popup, Theme, Settings) */}
        <ClockHeader
          settings={currentSettings}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenCalendar={() => setIsCalendarOpen(true)}
          user={user}
          syncStatus={syncStatus}
        />

        {/* Quick Search Bar */}
        <SearchBar />

        {/* Quick Links Row (Dastyar-style customizable shortcuts) */}
        {currentSettings.showQuickLinks && (
          <QuickLinks
            links={currentSettings.quickLinks || DEFAULT_LINKS}
            onAddLink={handleAddLink}
            onRemoveLink={handleRemoveLink}
          />
        )}

        {/* Hero Tasks Section with Week Days Strip */}
        <main className="w-full mt-2">
          <TaskManager
            tasks={tasks}
            categories={currentSettings.categories || DEFAULT_CATEGORIES}
            onAddCategory={(newCat: CategoryItem) => {
              const base =
                currentSettings.categories && currentSettings.categories.length > 0
                  ? currentSettings.categories
                  : DEFAULT_CATEGORIES;
              if (base.length >= MAX_CATEGORIES) return;
              handleUpdateSettings({ categories: [...base, newCat] });
            }}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            todayProgress={todayProgress}
            todayCompletedCount={todayCompletedTasks.length}
            todayTotalCount={todayTasks.length}
            is24Hour={currentSettings.clockFormat24}
            onAddTask={addTask}
            onUpdateTask={updateTask}
            onDeleteTask={deleteTask}
            onDeleteHabitSeries={deleteHabitSeries}
            onRestoreTask={restoreTask}
            onRestoreTasks={restoreTasks}
            onToggleTask={toggleTask}
            user={user}
            onSignInWithGoogle={handleGoogleSignIn}
            projects={projects}
            projectTasks={projectTasks}
            activeSectionTab={activeSectionTab}
            onChangeSectionTab={setActiveSectionTab}
            onCreateProject={createProject}
            onUpdateProjectName={updateProjectName}
            onInviteProjectMember={inviteMember}
            onRemoveProjectMember={removeMember}
            onAddProjectTask={addProjectTask}
            onUpdateProjectTask={updateProjectTask}
            onDeleteProjectTask={deleteProjectTask}
            onRestoreProjectTask={restoreProjectTask}
            onToggleProjectTask={toggleProjectTask}
          />
        </main>
      </div>

      {/* Minimal Footer */}
      <footer
        dir="ltr"
        className="w-full text-center py-4 text-xs text-m3-on-surface-variant/70 flex items-center justify-center gap-1.5 font-sans tracking-wide"
      >
        <span className="text-sm font-black text-m3-primary select-none">
          KARAM
        </span>
        <span>by</span>
        <span className="font-bold text-m3-on-surface-variant">
          forMEHRANP
        </span>
      </footer>

      {/* Calendar Pop-up Dialog */}
      <CalendarModal
        isOpen={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={(date) => {
          setSelectedDate(date);
          setIsCalendarOpen(false);
        }}
        tasksDatesSet={tasksDatesSet}
        getTasksCountForDate={getTasksCountForDate}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={currentSettings}
        onUpdateSettings={handleUpdateSettings}
        tasks={tasks}
        onImportAll={handleImportAll}
        user={user}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        isAuthLoading={isAuthLoading}
        authError={authError}
        onSignInWithGoogle={handleGoogleSignIn}
        onSyncNow={() => user && runCloudMerge(user.id)}
        onSignOut={handleSignOut}
        canInstallPwa={!isStandalone && Boolean(deferredInstallPrompt)}
        onInstallPwa={handleInstallPwa}
      />

      {/* Team Project Invitation Pop-up */}
      <ProjectInvitationModal
        invitations={invitations}
        onAccept={async (invitation) => {
          await acceptInvitation(invitation);
          setActiveSectionTab(invitation.projectId);
        }}
        onDecline={declineInvitation}
      />
    </div>
  );
};

export default App;
