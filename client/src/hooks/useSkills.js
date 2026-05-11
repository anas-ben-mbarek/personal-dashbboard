import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

const emptyStats = {
  byLevel: [],
  recentlyAcquired: [],
  usedInActiveProjects: []
};

export function useSkills(params = {}) {
  const [skills, setSkills] = useState([]);
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const paramsKey = JSON.stringify(params || {});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, statsData] = await Promise.all([api.skills.list(params), api.skills.stats()]);
      setSkills(rows);
      setStats(statsData);
      return { skills: rows, stats: statsData };
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setLoading(false);
    }
  }, [paramsKey]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return {
    skills,
    stats,
    loading,
    error,
    reload: load,
    createSkill: api.skills.create,
    updateSkill: api.skills.update,
    deleteSkill: api.skills.remove,
    linkProject: api.skills.linkProject,
    unlinkProject: api.skills.unlinkProject
  };
}
