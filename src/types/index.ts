export type TaskPriority = 'low' | 'medium' | 'high';

export type TaskCategory = string;

export interface CategoryItem {
  id: string;
  label: string;
  color: string;
}

export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export interface Task {
  id: string;
  title: string;
  description?: string;
  dueDate: string; // Jalali YYYY-MM-DD, e.g., '1403-09-04'
  reminderTime?: string; // HH:mm format, e.g., '14:30'
  priority: TaskPriority;
  category: TaskCategory;
  recurrence?: TaskRecurrence;
  habitSeriesId?: string;
  completed: boolean;
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number | null;
  projectId?: string;
  createdBy?: string;
  assigneeEmail?: string;
}

export type ProjectRole = 'manager' | 'member';

export type ProjectMemberStatus = 'pending' | 'accepted' | 'declined';

export interface ProjectMember {
  id: string;
  projectId: string;
  userId?: string | null;
  email: string;
  role: ProjectRole;
  status: ProjectMemberStatus;
  invitedBy?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  id: string;
  name: string;
  ownerId: string;
  ownerEmail: string;
  role: ProjectRole;
  members: ProjectMember[];
  createdAt: number;
  updatedAt: number;
}

export interface ProjectInvitation {
  memberId: string;
  projectId: string;
  projectName: string;
  ownerEmail: string;
  invitedEmail: string;
  createdAt: number;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export type ThemeMode = 'light' | 'dark' | 'system';

export type ColorTheme =
  | 'blue'
  | 'emerald'
  | 'purple'
  | 'amber'
  | 'slate'
  | 'rose'
  | 'teal'
  | 'indigo'
  | 'coral';

export interface QuickLink {
  id: string;
  title: string;
  url: string;
  iconName?: string;
}

export interface UserSettings {
  themeMode: ThemeMode;
  colorTheme: ColorTheme;
  clockFormat24: boolean;
  showSeconds: boolean;
  showQuickLinks: boolean;
  userName: string;
  quickLinks: QuickLink[];
  categories?: CategoryItem[];
  city?: string;
  showWeather?: boolean;
}

export type SideWidgetTab = 'notes' | 'pomodoro' | 'weather';

export interface JalaliDate {
  year: number;
  month: number;
  day: number;
}

export interface GregorianDate {
  year: number;
  month: number;
  day: number;
}

export type FilterStatus = 'all' | 'today' | 'selected' | 'pending' | 'completed';
