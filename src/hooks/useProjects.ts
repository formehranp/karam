import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { AuthUser } from '../services/auth';
import {
  Project,
  ProjectInvitation,
  Task,
  TaskCategory,
  TaskPriority,
  TaskRecurrence,
} from '../types';
import {
  createProject as createProjectRemote,
  createProjectTask as createProjectTaskRemote,
  fetchProjectTasks,
  fetchUserProjectsAndInvitations,
  inviteProjectMember as inviteProjectMemberRemote,
  removeProjectMember as removeProjectMemberRemote,
  respondToInvitation,
  updateProjectName as updateProjectNameRemote,
  updateProjectTaskRemote,
} from '../services/projects';
import { formatJalaliDateISO, getTodayJalali } from '../utils/jalali';

export function useProjects(user: AuthUser | null) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [invitations, setInvitations] = useState<ProjectInvitation[]>([]);
  const [projectTasks, setProjectTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const projectTasksRef = useRef<Task[]>(projectTasks);
  projectTasksRef.current = projectTasks;

  const refreshProjects = useCallback(async () => {
    if (!user || !supabase) {
      setProjects([]);
      setInvitations([]);
      setProjectTasks([]);
      return;
    }

    setIsLoading(true);
    try {
      const { projects: fetchedProjects, invitations: fetchedInvitations } =
        await fetchUserProjectsAndInvitations(user);

      setProjects(fetchedProjects);
      setInvitations(fetchedInvitations);

      if (fetchedProjects.length > 0) {
        const fetchedTasks = await fetchProjectTasks(fetchedProjects.map((p) => p.id));
        setProjectTasks(fetchedTasks);
      } else {
        setProjectTasks([]);
      }
      setError(null);
    } catch (err) {
      console.warn('Failed to fetch team projects:', err);
      setError(err instanceof Error ? err.message : 'خطا در بارگذاری پروژه‌ها');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  // Initial load & realtime subscriptions when signed in
  useEffect(() => {
    if (!user || !supabase) {
      setProjects([]);
      setInvitations([]);
      setProjectTasks([]);
      setError(null);
      return;
    }

    refreshProjects();

    const channel = supabase
      .channel(`karam-projects-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'projects' },
        () => {
          refreshProjects();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_members' },
        () => {
          refreshProjects();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'project_tasks' },
        () => {
          refreshProjects();
        }
      )
      .subscribe();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshProjects();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      supabase?.removeChannel(channel);
    };
  }, [user, refreshProjects]);

  const createProject = useCallback(
    async (name: string, memberEmails: string[]): Promise<Project> => {
      if (!user) {
        throw new Error('برای ایجاد پروژه تیمی ابتدا وارد حساب گوگل خود شوید.');
      }
      const created = await createProjectRemote({ name, memberEmails, user });
      setProjects((prev) => [...prev, created]);
      return created;
    },
    [user]
  );

  const updateProjectName = useCallback(async (projectId: string, name: string) => {
    const updatedName = await updateProjectNameRemote(projectId, name);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, name: updatedName, updatedAt: Date.now() } : p
      )
    );
    return updatedName;
  }, []);

  const removeMember = useCallback(async (projectId: string, memberId: string) => {
    await removeProjectMemberRemote(memberId);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, members: p.members.filter((m) => m.id !== memberId) }
          : p
      )
    );
  }, []);

  const inviteMember = useCallback(
    async (projectId: string, email: string) => {
      if (!user) {
        throw new Error('ابتدا وارد حساب گوگل خود شوید.');
      }
      const member = await inviteProjectMemberRemote({
        projectId,
        email,
        invitedBy: user.id,
      });
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const exists = p.members.some((m) => m.email === member.email);
          return {
            ...p,
            members: exists
              ? p.members.map((m) => (m.email === member.email ? member : m))
              : [...p.members, member],
          };
        })
      );
      return member;
    },
    [user]
  );

  const acceptInvitation = useCallback(
    async (invitation: ProjectInvitation) => {
      if (!user) return;
      await respondToInvitation({
        memberId: invitation.memberId,
        userId: user.id,
        accept: true,
      });
      setInvitations((prev) => prev.filter((inv) => inv.memberId !== invitation.memberId));
      await refreshProjects();
    },
    [user, refreshProjects]
  );

  const declineInvitation = useCallback(
    async (invitation: ProjectInvitation) => {
      if (!user) return;
      await respondToInvitation({
        memberId: invitation.memberId,
        userId: user.id,
        accept: false,
      });
      setInvitations((prev) => prev.filter((inv) => inv.memberId !== invitation.memberId));
    },
    [user]
  );

  const addProjectTask = useCallback(
    async (
      projectId: string,
      data: {
        title: string;
        description?: string;
        dueDate?: string;
        reminderTime?: string;
        priority?: TaskPriority;
        category?: TaskCategory;
        recurrence?: TaskRecurrence;
        assigneeEmail?: string;
      }
    ) => {
      if (!user) return;
      const now = Date.now();
      const optimisticTask: Task = {
        id: `ptask-${now}-${Math.random().toString(36).substring(2, 7)}`,
        projectId,
        createdBy: user.id,
        title: data.title.trim(),
        description: data.description?.trim() || undefined,
        dueDate: data.dueDate || formatJalaliDateISO(getTodayJalali()),
        reminderTime: data.reminderTime || undefined,
        priority: data.priority || 'medium',
        category: data.category || 'work',
        ...(data.recurrence && data.recurrence !== 'none'
          ? { recurrence: data.recurrence }
          : {}),
        ...(data.assigneeEmail ? { assigneeEmail: data.assigneeEmail } : {}),
        completed: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };

      setProjectTasks((prev) => [optimisticTask, ...prev]);

      try {
        const saved = await createProjectTaskRemote({
          projectId,
          userId: user.id,
          task: optimisticTask,
        });
        setProjectTasks((prev) => prev.map((t) => (t.id === optimisticTask.id ? saved : t)));
      } catch (err) {
        setProjectTasks((prev) => prev.filter((t) => t.id !== optimisticTask.id));
        setError(err instanceof Error ? err.message : 'خطا در ثبت تسک پروژه');
      }
    },
    [user]
  );

  const updateProjectTask = useCallback((id: string, updates: Partial<Task>) => {
    const now = Date.now();
    setProjectTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates, updatedAt: now } : t))
    );
    updateProjectTaskRemote(id, updates).catch((err) => {
      console.warn('Failed to update project task:', err);
      setError(err instanceof Error ? err.message : 'خطا در ویرایش تسک پروژه');
    });
  }, []);

  const toggleProjectTask = useCallback((id: string) => {
    const target = projectTasksRef.current.find((t) => t.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;
    const now = Date.now();

    setProjectTasks((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, completed: nextCompleted, updatedAt: now } : t
      )
    );

    updateProjectTaskRemote(id, { completed: nextCompleted }).catch((err) => {
      console.warn('Failed to toggle project task:', err);
      setProjectTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, completed: target.completed } : t))
      );
    });
  }, []);

  const deleteProjectTask = useCallback((id: string): Task | undefined => {
    const target = projectTasksRef.current.find((t) => t.id === id);
    if (!target) return undefined;

    setProjectTasks((prev) => prev.filter((t) => t.id !== id));

    updateProjectTaskRemote(id, { deletedAt: Date.now() }).catch((err) => {
      console.warn('Failed to delete project task:', err);
      setProjectTasks((prev) => [target, ...prev]);
    });

    return target;
  }, []);

  const restoreProjectTask = useCallback((task: Task) => {
    setProjectTasks((prev) => [task, ...prev]);
    updateProjectTaskRemote(task.id, { deletedAt: null }).catch((err) => {
      console.warn('Failed to restore project task:', err);
    });
  }, []);

  return {
    projects,
    invitations,
    projectTasks,
    isLoading,
    error,
    clearError: () => setError(null),
    refreshProjects,
    createProject,
    updateProjectName,
    inviteMember,
    removeMember,
    acceptInvitation,
    declineInvitation,
    addProjectTask,
    updateProjectTask,
    toggleProjectTask,
    deleteProjectTask,
    restoreProjectTask,
  };
}
