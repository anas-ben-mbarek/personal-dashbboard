import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

export function getWeekBounds(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(d.setDate(d.getDate() + diff));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    week_start: monday.toISOString().split('T')[0],
    week_end: sunday.toISOString().split('T')[0]
  };
}

export function useCurrentReview() {
  const [review, setReview] = useState(null);
  const [weekData, setWeekData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const current = await api.reviews.current();
      const data = await api.reviews.weekData(current.week_start);
      setReview(current);
      setWeekData(data);
      return current;
    } catch (loadError) {
      setError(loadError.message || 'Could not load review');
      throw loadError;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const saveReview = useCallback(async (weekStart, body) => {
    const saved = await api.reviews.save(weekStart, body);
    setReview(saved);
    return saved;
  }, []);

  const loadWeekData = useCallback(async (weekStart, commit = true) => {
    const data = await api.reviews.weekData(weekStart);
    if (commit) setWeekData(data);
    return data;
  }, []);

  return { review, weekData, loading, error, reload: load, saveReview, loadWeekData, setReview };
}

export function useReviewHistory({ page = 1, search = '' } = {}) {
  const [history, setHistory] = useState({ rows: [], page: 1, limit: 8, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api.reviews.list({ page, search });
      setHistory(rows);
      return rows;
    } catch (loadError) {
      setError(loadError.message || 'Could not load review history');
      throw loadError;
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return { history, loading, error, reload: load, setHistory };
}
