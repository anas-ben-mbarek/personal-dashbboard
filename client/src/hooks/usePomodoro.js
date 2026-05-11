import { useEffect } from 'react';
import { usePomodoroStore } from '../store/usePomodoroStore';

export function usePomodoro() {
  const state = usePomodoroStore();
  const loadSettings = usePomodoroStore((store) => store.loadSettings);
  const loadStats = usePomodoroStore((store) => store.loadStats);
  const loadSessions = usePomodoroStore((store) => store.loadSessions);

  useEffect(() => {
    Promise.all([loadSettings(), loadStats(), loadSessions({ page: 1, limit: 10 })]).catch(() => {});
  }, [loadSettings, loadStats, loadSessions]);

  return state;
}
