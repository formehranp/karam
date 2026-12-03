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
  assignee_email text,
  completed boolean not null default false,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint
);

alter table public.project_tasks add column if not exists assignee_email text;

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

-- 9. Atomic RPC for creating a project + manager + up to 5 invited members
create or replace function public.create_team_project(
  p_name text,
  p_member_emails text[] default '{}'::text[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_owner_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_project_id uuid;
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
  v_email text;
  v_clean_emails text[] := '{}'::text[];
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if trim(coalesce(p_name, '')) = '' then
    raise exception 'Project name is required' using errcode = '22023';
  end if;

  if v_owner_email = '' then
    select lower(trim(coalesce(u.email, ''))) into v_owner_email
    from auth.users u
    where u.id = v_uid;
  end if;

  foreach v_email in array coalesce(p_member_emails, '{}'::text[]) loop
    v_email := lower(trim(coalesce(v_email, '')));
    if v_email <> '' and v_email <> v_owner_email and not (v_email = any(v_clean_emails)) then
      v_clean_emails := array_append(v_clean_emails, v_email);
    end if;
  end loop;

  if coalesce(array_length(v_clean_emails, 1), 0) > 5 then
    raise exception 'Maximum 5 invitees allowed per project' using errcode = '22023';
  end if;

  insert into public.projects (name, owner_id, owner_email, created_at, updated_at)
  values (trim(p_name), v_uid, v_owner_email, v_now, v_now)
  returning id into v_project_id;

  insert into public.project_members (
    project_id, user_id, email, role, status, invited_by, created_at, updated_at
  ) values (
    v_project_id, v_uid, v_owner_email, 'manager', 'accepted', v_uid, v_now, v_now
  );

  foreach v_email in array v_clean_emails loop
    insert into public.project_members (
      project_id, user_id, email, role, status, invited_by, created_at, updated_at
    ) values (
      v_project_id, null, v_email, 'member', 'pending', v_uid, v_now, v_now
    )
    on conflict (project_id, email) do nothing;
  end loop;

  return v_project_id;
end;
$$;

-- 10. Explicit grants for authenticated role
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.projects to authenticated;
grant select, insert, update, delete on table public.project_members to authenticated;
grant select, insert, update, delete on table public.project_tasks to authenticated;
grant execute on function public.is_project_manager(uuid) to authenticated;
grant execute on function public.is_project_member(uuid) to authenticated;
grant execute on function public.is_project_invited_or_member(uuid) to authenticated;
grant execute on function public.create_team_project(text, text[]) to authenticated;

-- 11. Enable Realtime for live invitations and project task sync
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
