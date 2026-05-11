import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

export function useGoals(filters = {}) {
  const [goals, setGoals] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadGoals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api.goals.list(filters);
      setGoals(rows);
      return rows;
    } catch (loadError) {
      setError(loadError.message || 'Could not load goals');
      throw loadError;
    } finally {
      setLoading(false);
    }
  }, [JSON.stringify(filters || {})]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const next = await api.goals.stats();
      setStats(next);
      return next;
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoals().catch(() => {});
  }, [loadGoals]);

  useEffect(() => {
    loadStats().catch(() => {});
  }, [loadStats]);

  const replaceGoal = useCallback((goal) => {
    setGoals((current) => current.map((item) => (Number(item.id) === Number(goal.id) ? goal : item)));
  }, []);

  const createGoal = useCallback(
    async (body) => {
      const goal = await api.goals.create(body);
      await Promise.all([loadGoals(), loadStats()]);
      return goal;
    },
    [loadGoals, loadStats]
  );

  const updateGoal = useCallback(
    async (id, body) => {
      const goal = await api.goals.update(id, body);
      replaceGoal(goal);
      await loadStats();
      return goal;
    },
    [loadStats, replaceGoal]
  );

  const dropGoal = useCallback(
    async (id) => {
      const goal = await api.goals.drop(id);
      replaceGoal(goal);
      await loadStats();
      return goal;
    },
    [loadStats, replaceGoal]
  );

  const updateMilestone = useCallback(
    async (id, body) => {
      const result = await api.goals.updateMilestone(id, body);
      if (result.goal) replaceGoal(result.goal);
      await loadStats();
      return result;
    },
    [loadStats, replaceGoal]
  );

  const deleteMilestone = useCallback(
    async (id) => {
      const result = await api.goals.deleteMilestone(id);
      if (result.goal) replaceGoal(result.goal);
      await loadStats();
      return result;
    },
    [loadStats, replaceGoal]
  );

  const addCheckin = useCallback(
    async (id, body) => {
      const result = await api.goals.addCheckin(id, body);
      if (result.goal) replaceGoal(result.goal);
      return result;
    },
    [replaceGoal]
  );

  return {
    goals,
    stats,
    loading,
    statsLoading,
    error,
    loadGoals,
    loadStats,
    createGoal,
    updateGoal,
    dropGoal,
    updateMilestone,
    deleteMilestone,
    addCheckin,
    setGoals
  };
}
