import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { usePomodoroStore } from '../store/usePomodoroStore';

let dashboardCache = null;
let dashboardPromise = null;
let dashboardLoadedAt = 0;

function hydratePomodoro(data) {
  if (!data) return;
  usePomodoroStore.getState().hydrateFromDashboard({
    stats: data.pomodoroStats,
    settings: data.pomodoroSettings
  });
}

function loadDashboard() {
  const now = Date.now();
  if (dashboardCache && now - dashboardLoadedAt < 1000) {
    return Promise.resolve(dashboardCache);
  }
  if (!dashboardPromise) {
    dashboardPromise = api.dashboard.get().then((data) => {
      dashboardCache = data;
      dashboardLoadedAt = Date.now();
      dashboardPromise = null;
      hydratePomodoro(data);
      return data;
    });
  }
  return dashboardPromise;
}

export function useDashboard() {
  const [data, setData] = useState(dashboardCache);
  const [loading, setLoading] = useState(!dashboardCache);
  const [error, setError] = useState(null);

  const commitData = useCallback((updater) => {
    setData((current) => {
      const next = typeof updater === 'function' ? updater(current) : updater;
      dashboardCache = next;
      dashboardLoadedAt = Date.now();
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      dashboardCache = null;
      const next = await loadDashboard();
      commitData(next);
      return next;
    } catch (loadError) {
      setError(loadError.message || 'Could not load dashboard');
      throw loadError;
    } finally {
      setLoading(false);
    }
  }, [commitData]);

  useEffect(() => {
    let active = true;
    setLoading(!dashboardCache);
    loadDashboard()
      .then((next) => {
        if (!active) return;
        commitData(next);
        setError(null);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || 'Could not load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [commitData]);

  const updateFocusStatement = useCallback(
    async (value) => {
      const clean = String(value || '').trim();
      if (clean.length > 120) throw new Error('Focus statement must be 120 characters or less');
      const previous = data?.focusStatement || '';
      commitData((current) => ({ ...current, focusStatement: clean }));
      try {
        await api.settings.updateFocusStatement(clean);
      } catch (saveError) {
        commitData((current) => ({ ...current, focusStatement: previous }));
        throw saveError;
      }
    },
    [commitData, data?.focusStatement]
  );

  const toggleTask = useCallback(
    async (task) => {
      const completed = task.completed ? 0 : 1;
      const previous = data?.todayTasks || [];
      commitData((current) => ({
        ...current,
        todayTasks: (current?.todayTasks || []).map((item) =>
          Number(item.id) === Number(task.id)
            ? { ...item, completed, completed_at: completed ? new Date().toISOString() : null }
            : item
        )
      }));
      try {
        const saved = await api.todos.update(task.id, { completed });
        commitData((current) => ({
          ...current,
          todayTasks: (current?.todayTasks || []).map((item) =>
            Number(item.id) === Number(task.id) ? saved : item
          )
        }));
      } catch (saveError) {
        commitData((current) => ({ ...current, todayTasks: previous }));
        throw saveError;
      }
    },
    [commitData, data?.todayTasks]
  );

  const quickAddTask = useCallback(
    async (title) => {
      const clean = String(title || '').trim();
      if (!clean) throw new Error('Task title is required');
      const result = await api.todos.create({
        title: clean,
        priority: 'Normal',
        category: 'Work',
        date: data?.today
      });
      if (result?.todo) {
        commitData((current) => ({ ...current, todayTasks: [...(current?.todayTasks || []), result.todo] }));
      }
      return result;
    },
    [commitData, data?.today]
  );

  return { data, loading, error, refresh, updateFocusStatement, toggleTask, quickAddTask };
}
