import { supabase } from '../lib/supabase';
import { AuthUser } from './auth';
import {
  Project,
  ProjectInvitation,
  ProjectMember,
  ProjectMemberStatus,
  ProjectRole,
  Task,
  TaskCategory,
  TaskPriority,
  TaskRecurrence,
} from '../types';

interface RemoteProjectRow {
  id: string;
  name: string;
  owner_id: string;
  owner_email: string;
  created_at: number;
  updated_at: number;
}

interface RemoteProjectMemberRow {
  id: string;
  project_id: string;
  user_id: string | null;
  email: string;
  role: ProjectRole;
  status: ProjectMemberStatus;
  invited_by: string | null;
  created_at: number;
  updated_at: number;
}

interface RemoteProjectTaskRow {
  id: string;
  project_id: string;
  created_by: string;
  title: string;
  description: string | null;
  due_date: string;
  reminder_time: string | null;
  priority: TaskPriority;
  category: TaskCategory;
  recurrence: TaskRecurrence | null;
  habit_series_id: string | null;
  assignee_email?: string | null;
  completed: boolean;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export const MAX_PROJECT_INVITEES = 5;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function remoteMemberToLocal(row: RemoteProjectMemberRow): ProjectMember {
  return {
    id: row.id,
    projectId: row.project_id,
    userId: row.user_id,
    email: normalizeEmail(row.email),
    role: row.role === 'manager' ? 'manager' : 'member',
    status: row.status,
    invitedBy: row.invited_by,
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Date.now(),
  };
}

function remoteProjectTaskToTask(row: RemoteProjectTaskRow): Task {
  return {
    id: row.id,
    projectId: row.project_id,
    createdBy: row.created_by,
    title: row.title,
    ...(row.description ? { description: row.description } : {}),
    dueDate: row.due_date,
    ...(row.reminder_time ? { reminderTime: row.reminder_time } : {}),
    priority: row.priority || 'medium',
    category: row.category || 'work',
    ...(row.recurrence && row.recurrence !== 'none' ? { recurrence: row.recurrence } : {}),
    ...(row.habit_series_id ? { habitSeriesId: row.habit_series_id } : {}),
    ...(row.assignee_email ? { assigneeEmail: normalizeEmail(row.assignee_email) } : {}),
    completed: Boolean(row.completed),
    createdAt: Number(row.created_at) || Date.now(),
    updatedAt: Number(row.updated_at) || Number(row.created_at) || Date.now(),
    deletedAt:
      row.deleted_at !== null && row.deleted_at !== undefined
        ? Number(row.deleted_at)
        : null,
  };
}

function formatSupabaseError(err: unknown, fallback: string): Error {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: string }).code || '');
    const msg = 'message' in err ? String((err as { message?: string }).message || '') : '';
    if (code === '42P01' || code === 'PGRST205') {
      return new Error(
        'جداول پروژه‌های تیمی در Supabase ساخته نشده‌اند. لطفاً فایل supabase/migrations/team_projects.sql را در SQL Editor اجرا کنید.'
      );
    }
    if (code === '42501') {
      return new Error(
        msg
          ? `شما مجوز انجام این عملیات را ندارید (${msg}).`
          : 'شما مجوز انجام این عملیات را ندارید.'
      );
    }
    if (msg) {
      return new Error(msg);
    }
  }
  if (err instanceof Error) return err;
  return new Error(fallback);
}

/**
 * Fetches all accepted projects (with full member list) and pending invitations for the signed-in user.
 */
export async function fetchUserProjectsAndInvitations(user: AuthUser): Promise<{
  projects: Project[];
  invitations: ProjectInvitation[];
}> {
  if (!supabase) {
    return { projects: [], invitations: [] };
  }

  const userEmail = normalizeEmail(user.email || '');

  const [projectsRes, membersRes] = await Promise.all([
    supabase.from('projects').select('*').order('created_at', { ascending: true }),
    supabase.from('project_members').select('*').order('created_at', { ascending: true }),
  ]);

  if (projectsRes.error) {
    throw formatSupabaseError(projectsRes.error, 'خطا در دریافت لیست پروژه‌ها');
  }
  if (membersRes.error) {
    throw formatSupabaseError(membersRes.error, 'خطا در دریافت اعضای پروژه‌ها');
  }

  const projectRows = (projectsRes.data || []) as RemoteProjectRow[];
  const memberRows = ((membersRes.data || []) as RemoteProjectMemberRow[]).map(remoteMemberToLocal);

  const membersByProject = new Map<string, ProjectMember[]>();
  for (const m of memberRows) {
    const list = membersByProject.get(m.projectId) || [];
    list.push(m);
    membersByProject.set(m.projectId, list);
  }

  const projects: Project[] = [];
  const invitations: ProjectInvitation[] = [];

  for (const row of projectRows) {
    const members = membersByProject.get(row.id) || [];
    const isOwner = row.owner_id === user.id;
    const myMembership = members.find(
      (m) => m.userId === user.id || (userEmail && m.email === userEmail)
    );

    if (isOwner || myMembership?.status === 'accepted') {
      const role: ProjectRole =
        isOwner || myMembership?.role === 'manager' ? 'manager' : 'member';
      projects.push({
        id: row.id,
        name: row.name,
        ownerId: row.owner_id,
        ownerEmail: normalizeEmail(row.owner_email),
        role,
        members,
        createdAt: Number(row.created_at) || Date.now(),
        updatedAt: Number(row.updated_at) || Date.now(),
      });
    } else if (myMembership?.status === 'pending') {
      invitations.push({
        memberId: myMembership.id,
        projectId: row.id,
        projectName: row.name,
        ownerEmail: normalizeEmail(row.owner_email),
        invitedEmail: myMembership.email,
        createdAt: myMembership.createdAt,
      });
    }
  }

  return { projects, invitations };
}

/**
 * Creates a new team project, sets the creator as manager by default,
 * and invites teammates by Gmail/email address.
 */
export async function createProject(params: {
  name: string;
  memberEmails: string[];
  user: AuthUser;
}): Promise<Project> {
  if (!supabase) {
    throw new Error('اتصال به Supabase پیکربندی نشده است.');
  }

  const trimmedName = params.name.trim();
  if (!trimmedName) {
    throw new Error('نام پروژه نمی‌تواند خالی باشد.');
  }

  const now = Date.now();
  const ownerEmail = normalizeEmail(params.user.email || '');

  // Deduplicate and sanitize invited emails (excluding owner)
  const uniqueInvitees = Array.from(
    new Set(
      params.memberEmails
        .map(normalizeEmail)
        .filter((email) => email && isValidEmail(email) && email !== ownerEmail)
    )
  );

  if (uniqueInvitees.length > MAX_PROJECT_INVITEES) {
    throw new Error(`حداکثر می‌توانید تا ${MAX_PROJECT_INVITEES} نفر را به هر پروژه دعوت کنید.`);
  }

  // Prefer atomic SECURITY DEFINER RPC (avoids RLS issues & orphan projects)
  const { data: rpcProjectId, error: rpcError } = await supabase.rpc('create_team_project', {
    p_name: trimmedName,
    p_member_emails: uniqueInvitees,
  });

  if (!rpcError && rpcProjectId) {
    const projectId = String(rpcProjectId);
    const [projectRes, membersRes] = await Promise.all([
      supabase.from('projects').select('*').eq('id', projectId).single(),
      supabase.from('project_members').select('*').eq('project_id', projectId),
    ]);

    if (!projectRes.error && projectRes.data) {
      const createdRow = projectRes.data as RemoteProjectRow;
      return {
        id: createdRow.id,
        name: createdRow.name,
        ownerId: createdRow.owner_id,
        ownerEmail: normalizeEmail(createdRow.owner_email),
        role: 'manager',
        members: ((membersRes.data || []) as RemoteProjectMemberRow[]).map(remoteMemberToLocal),
        createdAt: Number(createdRow.created_at) || now,
        updatedAt: Number(createdRow.updated_at) || now,
      };
    }

    return {
      id: projectId,
      name: trimmedName,
      ownerId: params.user.id,
      ownerEmail,
      role: 'manager',
      members: [
        {
          id: `local-owner-${now}`,
          projectId,
          userId: params.user.id,
          email: ownerEmail,
          role: 'manager',
          status: 'accepted',
          invitedBy: params.user.id,
          createdAt: now,
          updatedAt: now,
        },
        ...uniqueInvitees.map((email, i) => ({
          id: `local-inv-${now}-${i}`,
          projectId,
          userId: null,
          email,
          role: 'member' as ProjectRole,
          status: 'pending' as ProjectMemberStatus,
          invitedBy: params.user.id,
          createdAt: now,
          updatedAt: now,
        })),
      ],
      createdAt: now,
      updatedAt: now,
    };
  }

  const rpcMissing =
    rpcError &&
    (rpcError.code === 'PGRST202' ||
      rpcError.code === '42883' ||
      rpcError.message?.toLowerCase().includes('create_team_project'));

  if (rpcError && !rpcMissing) {
    throw formatSupabaseError(rpcError, 'خطا در ایجاد پروژه جدید');
  }

  const { data: projectData, error: projectError } = await supabase
    .from('projects')
    .insert({
      name: trimmedName,
      owner_id: params.user.id,
      owner_email: ownerEmail,
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (projectError || !projectData) {
    throw formatSupabaseError(projectError, 'خطا در ایجاد پروژه جدید');
  }

  const createdRow = projectData as RemoteProjectRow;

  const memberInserts = [
    {
      project_id: createdRow.id,
      user_id: params.user.id,
      email: ownerEmail,
      role: 'manager' as ProjectRole,
      status: 'accepted' as ProjectMemberStatus,
      invited_by: params.user.id,
      created_at: now,
      updated_at: now,
    },
    ...uniqueInvitees.map((email) => ({
      project_id: createdRow.id,
      user_id: null,
      email,
      role: 'member' as ProjectRole,
      status: 'pending' as ProjectMemberStatus,
      invited_by: params.user.id,
      created_at: now,
      updated_at: now,
    })),
  ];

  const { data: insertedMembers, error: membersError } = await supabase
    .from('project_members')
    .insert(memberInserts)
    .select('*');

  if (membersError) {
    throw formatSupabaseError(membersError, 'پروژه ساخته شد اما خطا در ثبت اعضا رخ داد');
  }

  return {
    id: createdRow.id,
    name: createdRow.name,
    ownerId: createdRow.owner_id,
    ownerEmail,
    role: 'manager',
    members: ((insertedMembers || []) as RemoteProjectMemberRow[]).map(remoteMemberToLocal),
    createdAt: Number(createdRow.created_at) || now,
    updatedAt: Number(createdRow.updated_at) || now,
  };
}

/**
 * Updates a project's name (manager only via RLS).
 */
export async function updateProjectName(projectId: string, name: string): Promise<string> {
  if (!supabase) {
    throw new Error('اتصال به Supabase پیکربندی نشده است.');
  }

  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('نام پروژه نمی‌تواند خالی باشد.');
  }

  const { error } = await supabase
    .from('projects')
    .update({
      name: trimmed,
      updated_at: Date.now(),
    })
    .eq('id', projectId);

  if (error) {
    throw formatSupabaseError(error, 'خطا در ویرایش نام پروژه');
  }

  return trimmed;
}

/**
 * Removes a member from a project (manager only via RLS).
 */
export async function removeProjectMember(memberId: string): Promise<void> {
  if (!supabase) {
    throw new Error('اتصال به Supabase پیکربندی نشده است.');
  }

  const { error } = await supabase
    .from('project_members')
    .delete()
    .eq('id', memberId);

  if (error) {
    throw formatSupabaseError(error, 'خطا در حذف عضو از پروژه');
  }
}

/**
 * Invites a new member (or re-invites a declined member) to an existing project.
 */
export async function inviteProjectMember(params: {
  projectId: string;
  email: string;
  invitedBy: string;
}): Promise<ProjectMember> {
  if (!supabase) {
    throw new Error('اتصال به Supabase پیکربندی نشده است.');
  }

  const email = normalizeEmail(params.email);
  if (!isValidEmail(email)) {
    throw new Error('لطفاً یک آدرس جیمیل / ایمیل معتبر وارد کنید.');
  }

  // Enforce max 5 invited teammates per project (excluding manager and declined rows)
  const { data: existingMembers, error: countError } = await supabase
    .from('project_members')
    .select('email, role, status')
    .eq('project_id', params.projectId);

  if (countError) {
    throw formatSupabaseError(countError, 'خطا در بررسی ظرفیت اعضای پروژه');
  }

  const activeInvitees = (existingMembers || []).filter(
    (m) =>
      m.role !== 'manager' &&
      m.status !== 'declined' &&
      normalizeEmail(m.email) !== email
  );

  if (activeInvitees.length >= MAX_PROJECT_INVITEES) {
    throw new Error('ظرفیت دعوت این پروژه تکمیل است (حداکثر ۵ نفر).');
  }

  const now = Date.now();
  const { data, error } = await supabase
    .from('project_members')
    .upsert(
      {
        project_id: params.projectId,
        email,
        role: 'member',
        status: 'pending',
        invited_by: params.invitedBy,
        created_at: now,
        updated_at: now,
      },
      { onConflict: 'project_id,email' }
    )
    .select('*')
    .single();

  if (error || !data) {
    throw formatSupabaseError(error, 'خطا در ارسال دعوت‌نامه');
  }

  return remoteMemberToLocal(data as RemoteProjectMemberRow);
}

/**
 * Accepts or declines a pending project invitation.
 */
export async function respondToInvitation(params: {
  memberId: string;
  userId: string;
  accept: boolean;
}): Promise<void> {
  if (!supabase) {
    throw new Error('اتصال به Supabase پیکربندی نشده است.');
  }

  const { error } = await supabase
    .from('project_members')
    .update({
      status: params.accept ? 'accepted' : 'declined',
      user_id: params.userId,
      updated_at: Date.now(),
    })
    .eq('id', params.memberId);

  if (error) {
    throw formatSupabaseError(error, 'خطا در ثبت پاسخ دعوت‌نامه');
  }
}

/**
 * Fetches all non-deleted tasks for the given project IDs.
 */
export async function fetchProjectTasks(projectIds: string[]): Promise<Task[]> {
  if (!supabase || projectIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('project_tasks')
    .select('*')
    .in('project_id', projectIds)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw formatSupabaseError(error, 'خطا در دریافت تسک‌های پروژه');
  }

  return ((data || []) as RemoteProjectTaskRow[]).map(remoteProjectTaskToTask);
}

/**
 * Creates a task inside a team project (enforced to managers by RLS).
 */
export async function createProjectTask(params: {
  projectId: string;
  userId: string;
  task: Task;
}): Promise<Task> {
  if (!supabase) {
    throw new Error('اتصال به Supabase پیکربندی نشده است.');
  }

  const { projectId, userId, task } = params;
  const now = task.updatedAt ?? task.createdAt ?? Date.now();

  const { data, error } = await supabase
    .from('project_tasks')
    .insert({
      id: task.id,
      project_id: projectId,
      created_by: userId,
      title: task.title,
      description: task.description ?? null,
      due_date: task.dueDate,
      reminder_time: task.reminderTime ?? null,
      priority: task.priority,
      category: task.category,
      recurrence: task.recurrence && task.recurrence !== 'none' ? task.recurrence : null,
      habit_series_id: task.habitSeriesId ?? null,
      assignee_email: task.assigneeEmail ? normalizeEmail(task.assigneeEmail) : null,
      completed: task.completed,
      created_at: task.createdAt,
      updated_at: now,
      deleted_at: null,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw formatSupabaseError(error, 'خطا در ثبت تسک پروژه');
  }

  return remoteProjectTaskToTask(data as RemoteProjectTaskRow);
}

/**
 * Updates a project task (completion toggle or manager edits).
 */
export async function updateProjectTaskRemote(
  taskId: string,
  updates: Partial<Task>
): Promise<void> {
  if (!supabase) {
    throw new Error('اتصال به Supabase پیکربندی نشده است.');
  }

  const payload: Record<string, unknown> = {
    updated_at: Date.now(),
  };

  if (updates.title !== undefined) payload.title = updates.title;
  if (updates.description !== undefined) payload.description = updates.description ?? null;
  if (updates.dueDate !== undefined) payload.due_date = updates.dueDate;
  if (updates.reminderTime !== undefined) payload.reminder_time = updates.reminderTime ?? null;
  if (updates.priority !== undefined) payload.priority = updates.priority;
  if (updates.category !== undefined) payload.category = updates.category;
  if (updates.recurrence !== undefined) {
    payload.recurrence = updates.recurrence !== 'none' ? updates.recurrence : null;
  }
  if (updates.assigneeEmail !== undefined) {
    payload.assignee_email = updates.assigneeEmail ? normalizeEmail(updates.assigneeEmail) : null;
  }
  if (updates.completed !== undefined) payload.completed = updates.completed;
  if (updates.deletedAt !== undefined) payload.deleted_at = updates.deletedAt;

  const { error } = await supabase
    .from('project_tasks')
    .update(payload)
    .eq('id', taskId);

  if (error) {
    throw formatSupabaseError(error, 'خطا در به‌روزرسانی تسک پروژه');
  }
}
