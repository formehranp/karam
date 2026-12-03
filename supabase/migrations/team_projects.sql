-- Team Projects & Invitations Migration for Karam
-- Run this script once in your Supabase SQL Editor.

-- 1. Projects table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  owner_email text not null,
  created_at bigint not null,
  updated_at bigint not null
);

-- 2. Project members & invitations table
create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  role text not null default 'member' check (role in ('manager', 'member')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at bigint not null,
  updated_at bigint not null,
  unique (project_id, email)
);

create index if not exists idx_project_members_project_id on public.project_members(project_id);
create index if not exists idx_project_members_user_id on public.project_members(user_id);
create index if not exists idx_project_members_email_lower on public.project_members(lower(email));

-- 3. Project tasks table
create table if not exists public.project_tasks (
  id text primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  due_date text not null,
  reminder_time text,
  priority text not null default 'medium',
  category text not null default 'work',
  recurrence text,
  habit_series_id text,
  completed boolean not null default false,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint
);

create index if not exists idx_project_tasks_project_id on public.project_tasks(project_id);

-- 4. Helper functions (SECURITY DEFINER to avoid RLS recursion)
create or replace function public.is_project_manager(p_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and p.owner_id = auth.uid()
  )
  or exists (
    select 1
    from public.project_members pm
    where pm.project_id = p_project_id
      and pm.role = 'manager'
      and pm.status = 'accepted'
      and (
        pm.user_id = auth.uid()
        or lower(pm.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
  );
$$;

create or replace function public.is_project_member(p_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and p.owner_id = auth.uid()
  )
  or exists (
    select 1
    from public.project_members pm
    where pm.project_id = p_project_id
      and pm.status = 'accepted'
      and (
        pm.user_id = auth.uid()
        or lower(pm.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
  );
$$;

create or replace function public.is_project_invited_or_member(p_project_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and p.owner_id = auth.uid()
  )
  or exists (
    select 1
    from public.project_members pm
    where pm.project_id = p_project_id
      and pm.status in ('pending', 'accepted')
      and (
        pm.user_id = auth.uid()
        or lower(pm.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
  );
$$;

-- 5. Enable Row Level Security
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_tasks enable row level security;

-- 6. RLS Policies for projects
drop policy if exists "projects_select" on public.projects;
create policy "projects_select" on public.projects
  for select
  using (owner_id = auth.uid() or public.is_project_invited_or_member(id));

drop policy if exists "projects_insert" on public.projects;
create policy "projects_insert" on public.projects
  for insert
  with check (owner_id = auth.uid());

drop policy if exists "projects_update" on public.projects;
create policy "projects_update" on public.projects
  for update
  using (public.is_project_manager(id));

drop policy if exists "projects_delete" on public.projects;
create policy "projects_delete" on public.projects
  for delete
  using (owner_id = auth.uid());

-- 7. RLS Policies for project_members
drop policy if exists "project_members_select" on public.project_members;
create policy "project_members_select" on public.project_members
  for select
  using (
    public.is_project_invited_or_member(project_id)
    or user_id = auth.uid()
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "project_members_insert" on public.project_members;
create policy "project_members_insert" on public.project_members
  for insert
  with check (public.is_project_manager(project_id));

drop policy if exists "project_members_update" on public.project_members;
create policy "project_members_update" on public.project_members
  for update
  using (
    public.is_project_manager(project_id)
    or user_id = auth.uid()
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "project_members_delete" on public.project_members;
create policy "project_members_delete" on public.project_members
  for delete
  using (
    public.is_project_manager(project_id)
    or user_id = auth.uid()
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- 8. RLS Policies for project_tasks
-- Only project managers can insert/delete tasks; all accepted members can view and toggle completion.
drop policy if exists "project_tasks_select" on public.project_tasks;
create policy "project_tasks_select" on public.project_tasks
  for select
  using (public.is_project_member(project_id));

drop policy if exists "project_tasks_insert" on public.project_tasks;
create policy "project_tasks_insert" on public.project_tasks
  for insert
  with check (public.is_project_manager(project_id) and created_by = auth.uid());

drop policy if exists "project_tasks_update" on public.project_tasks;
create policy "project_tasks_update" on public.project_tasks
  for update
  using (public.is_project_member(project_id));

drop policy if exists "project_tasks_delete" on public.project_tasks;
create policy "project_tasks_delete" on public.project_tasks
  for delete
  using (public.is_project_manager(project_id));

-- 9. Enable Realtime for live invitations and project task sync
do $$
begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.project_members;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.project_tasks;
exception when duplicate_object then null;
end $$;
