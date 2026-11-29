import { supabase } from '../lib/supabase';
import { Task, TaskCategory, TaskPriority, TaskRecurrence, UserSettings } from '../types';

export interface RemoteTaskRow {
  user_id: string;
  id: string;
  title: string;
  description: string | null;
  due_date: string;
  reminder_time: string | null;
  priority: TaskPriority;
  category: TaskCategory;
  recurrence?: TaskRecurrence | null;
  habit_series_id?: string | null;
  completed: boolean;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface RemoteUserSettingsRow {
  user_id: string;
  settings: UserSettings;
  updated_at: number;
}

function taskToRemoteRow(task: Task, userId: string): RemoteTaskRow {
  const updatedAt = task.updatedAt ?? task.createdAt ?? Date.now();
  return {
    user_id: userId,
    id: task.id,
    title: task.title,
    description: task.description ?? null,
    due_date: task.dueDate,
    reminder_time: task.reminderTime ?? null,
    priority: task.priority,
    category: task.category,
    completed: task.completed,
    created_at: task.createdAt,
    updated_at: updatedAt,
    deleted_at: task.deletedAt ?? null,
  };
}

function remoteRowToTask(row: RemoteTaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    ...(row.description ? { description: row.description } : {}),
    dueDate: row.due_date,
    ...(row.reminder_time ? { reminderTime: row.reminder_time } : {}),
    priority: row.priority || 'medium',
    category: row.category || 'other',
    ...(row.recurrence && row.recurrence !== 'none' ? { recurrence: row.recurrence } : {}),
    ...(row.habit_series_id ? { habitSeriesId: row.habit_series_id } : {}),
    completed: Boolean(row.completed),
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Number(row.created_at) || Date.now(),
    deletedAt: row.deleted_at !== null && row.deleted_at !== undefined ? Number(row.deleted_at) : null,
  };
}

/**
 * Non-destructive LWW (Last-Write-Wins) merge by task `id` using `updatedAt`.
 * Never drops tasks from either local or remote.
 */
export function mergeTasks(localTasks: Task[], remoteTasks: Task[]): Task[] {
  const mergedMap = new Map<string, Task>();

  for (const local of localTasks) {
    mergedMap.set(local.id, {
      ...local,
      updatedAt: local.updatedAt ?? local.createdAt,
      deletedAt: local.deletedAt ?? null,
    });
  }

  for (const remote of remoteTasks) {
    const existing = mergedMap.get(remote.id);
    if (!existing) {
      mergedMap.set(remote.id, remote);
      continue;
    }

    const existingUpdated = existing.updatedAt ?? existing.createdAt ?? 0;
    const remoteUpdated = remote.updatedAt ?? remote.createdAt ?? 0;

    if (remoteUpdated > existingUpdated) {
      // Preserve local habit metadata if remote table doesn't store optional habit columns
      mergedMap.set(remote.id, {
        ...remote,
        ...(remote.recurrence ? {} : existing.recurrence ? { recurrence: existing.recurrence } : {}),
        ...(remote.habitSeriesId
          ? {}
          : existing.habitSeriesId
          ? { habitSeriesId: existing.habitSeriesId }
          : {}),
      });
    }
  }

  return Array.from(mergedMap.values()).sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Pulls remote tasks + settings, merges non-destructively with local state,
 * and upserts any newer local items back to Supabase.
 */
export async function syncAllWithCloud(params: {
  userId: string;
  localTasks: Task[];
  localSettings: UserSettings;
  localSettingsUpdatedAt: number;
}): Promise<{
  mergedTasks: Task[];
  mergedSettings: UserSettings;
  settingsUpdatedAt: number;
  syncedAt: number;
}> {
  if (!supabase) {
    throw new Error('Supabase is not configured');
  }

  const { userId, localTasks, localSettings, localSettingsUpdatedAt } = params;

  const [tasksRes, settingsRes] = await Promise.all([
    supabase.from('tasks').select('*').eq('user_id', userId),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  if (tasksRes.error) throw tasksRes.error;
  if (settingsRes.error) throw settingsRes.error;

  const remoteTasks = ((tasksRes.data || []) as RemoteTaskRow[]).map(remoteRowToTask);
  const mergedTasks = mergeTasks(localTasks, remoteTasks);

  // Upsert merged tasks so any local-only or newer local tasks reach the cloud
  if (mergedTasks.length > 0) {
    const rowsToUpsert = mergedTasks.map((t) => taskToRemoteRow(t, userId));
    const { error: upsertTasksError } = await supabase
      .from('tasks')
      .upsert(rowsToUpsert, { onConflict: 'user_id,id' });
    if (upsertTasksError) throw upsertTasksError;
  }

  // Merge settings by updated_at
  const remoteSettingsRow = settingsRes.data as RemoteUserSettingsRow | null;
  let mergedSettings = localSettings;
  let finalSettingsUpdatedAt = localSettingsUpdatedAt;

  if (remoteSettingsRow && remoteSettingsRow.updated_at > localSettingsUpdatedAt) {
    mergedSettings = { ...localSettings, ...remoteSettingsRow.settings };
    finalSettingsUpdatedAt = remoteSettingsRow.updated_at;
  } else {
    const now = localSettingsUpdatedAt || Date.now();
    const { error: upsertSettingsError } = await supabase.from('user_settings').upsert(
      {
        user_id: userId,
        settings: localSettings,
        updated_at: now,
      },
      { onConflict: 'user_id' }
    );
    if (upsertSettingsError) throw upsertSettingsError;
    finalSettingsUpdatedAt = now;
  }

  return {
    mergedTasks,
    mergedSettings,
    settingsUpdatedAt: finalSettingsUpdatedAt,
    syncedAt: Date.now(),
  };
}

/**
 * Upserts local tasks and settings directly to Supabase (used by debounced auto-sync).
 */
export async function pushChangesToCloud(params: {
  userId: string;
  tasks: Task[];
  settings: UserSettings;
  settingsUpdatedAt: number;
}): Promise<number> {
  if (!supabase) {
    throw new Error('Supabase is not configured');
  }

  const { userId, tasks, settings, settingsUpdatedAt } = params;

  if (tasks.length > 0) {
    const rows = tasks.map((t) => taskToRemoteRow(t, userId));
    const { error: tasksError } = await supabase
      .from('tasks')
      .upsert(rows, { onConflict: 'user_id,id' });
    if (tasksError) throw tasksError;
  }

  const { error: settingsError } = await supabase.from('user_settings').upsert(
    {
      user_id: userId,
      settings,
      updated_at: settingsUpdatedAt || Date.now(),
    },
    { onConflict: 'user_id' }
  );
  if (settingsError) throw settingsError;

  return Date.now();
}
