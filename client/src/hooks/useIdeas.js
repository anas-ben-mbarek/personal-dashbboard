import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

export function useIdeas(params = {}, archivedParams = {}) {
  const [ideas, setIdeas] = useState([]);
  const [archivedIdeas, setArchivedIdeas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const paramsKey = JSON.stringify(params || {});
  const archivedKey = JSON.stringify(archivedParams || {});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [activeRows, archivedRows] = await Promise.all([
        api.ideas.list(params),
        api.ideas.archived(archivedParams)
      ]);
      setIdeas(activeRows);
      setArchivedIdeas(archivedRows);
      return { ideas: activeRows, archivedIdeas: archivedRows };
    } catch (requestError) {
      setError(requestError.message);
      throw requestError;
    } finally {
      setLoading(false);
    }
  }, [paramsKey, archivedKey]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return {
    ideas,
    archivedIdeas,
    loading,
    error,
    reload: load,
    createIdea: api.ideas.create,
    updateIdea: api.ideas.update,
    archiveIdea: api.ideas.archive,
    convertIdea: api.ideas.convert
  };
}
