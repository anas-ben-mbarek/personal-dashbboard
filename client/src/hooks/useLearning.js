import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

const emptyStats = {
  inProgress: [],
  completedThisMonth: 0,
  totalHours: 0,
  bySourceType: [],
  byStatus: []
};

export function useLearning(params = {}) {
  const [topics, setTopics] = useState([]);
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const paramsKey = JSON.stringify(params || {});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [topicRows, statsData] = await Promise.all([api.learning.list(params), api.learning.stats()]);
      setTopics(topicRows);
      setStats(statsData);
      return { topics: topicRows, stats: statsData };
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
    topics,
    stats,
    loading,
    error,
    reload: load,
    createTopic: api.learning.create,
    updateTopic: api.learning.update,
    deleteTopic: api.learning.remove,
    addTag: api.learning.addTag,
    removeTag: api.learning.removeTag
  };
}
