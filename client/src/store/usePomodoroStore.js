import { create } from 'zustand';
import { api } from '../lib/api';

const defaultSettings = {
  focus_duration: 25,
  short_break: 5,
  long_break: 15,
  sessions_before_long_break: 4,
  sound_enabled: 1
};

let timerId = null;

function durationForMode(mode, settings) {
  const key = mode === 'focus' ? 'focus_duration' : mode;
  return Number(settings[key] || defaultSettings[key]) * 60;
}

function durationMinutesForMode(mode, settings) {
  const key = mode === 'focus' ? 'focus_duration' : mode;
  return Number(settings[key] || defaultSettings[key]);
}

function clearTimer() {
  if (timerId) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function playBeep() {
  if (typeof window === 'undefined') return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(880, context.currentTime);
  gain.gain.setValueAtTime(0.001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.28);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.3);
}

export const usePomodoroStore = create((set, get) => ({
  mode: 'focus',
  secondsLeft: durationForMode('focus', defaultSettings),
  isRunning: false,
  completing: false,
  sessionCount: 0,
  totalTodayCount: 0,
  currentLabel: '',
  currentProjectId: null,
  currentTopicId: null,
  sessionStartedAt: null,
  settings: defaultSettings,
  stats: {
    today: { sessions: 0, minutes: 0 },
    thisWeek: [],
    allTime: { sessions: 0, minutes: 0, hours: 0 },
    streak: 0,
    byProject: [],
    byTopic: []
  },
  sessions: { rows: [], page: 1, limit: 10, total: 0, totalPages: 1 },
  lastSavedSession: null,
  error: null,
  setSetup: (field, value) => set({ [field]: value }),
  loadSettings: async () => {
    const settings = await api.pomodoro.settings();
    set((state) => ({
      settings,
      secondsLeft: state.isRunning ? state.secondsLeft : durationForMode(state.mode, settings)
    }));
    return settings;
  },
  updateSettings: async (body) => {
    const settings = await api.pomodoro.updateSettings(body);
    set((state) => ({
      settings,
      secondsLeft: state.isRunning ? state.secondsLeft : durationForMode(state.mode, settings)
    }));
    return settings;
  },
  loadStats: async () => {
    const stats = await api.pomodoro.stats();
    set({ stats, totalTodayCount: stats.today.sessions });
    return stats;
  },
  hydrateFromDashboard: ({ stats, settings }) => {
    set((state) => ({
      settings: settings || state.settings,
      stats: stats ? { ...state.stats, ...stats } : state.stats,
      totalTodayCount: stats?.today?.sessions ?? state.totalTodayCount,
      secondsLeft:
        state.isRunning || state.completing
          ? state.secondsLeft
          : durationForMode(state.mode, settings || state.settings)
    }));
  },
  loadSessions: async (params = { page: 1, limit: 10 }) => {
    const sessions = await api.pomodoro.sessions(params);
    set({ sessions });
    return sessions;
  },
  start: () => {
    const state = get();
    if (state.isRunning || state.completing) return;
    set({
      isRunning: true,
      sessionStartedAt: state.sessionStartedAt || new Date(),
      error: null
    });
    clearTimer();
    timerId = window.setInterval(() => get().tick(), 1000);
  },
  pause: () => {
    clearTimer();
    set({ isRunning: false });
  },
  reset: () => {
    clearTimer();
    const state = get();
    set({
      isRunning: false,
      completing: false,
      secondsLeft: durationForMode(state.mode, state.settings),
      sessionStartedAt: null
    });
  },
  tick: () => {
    const state = get();
    if (!state.isRunning || state.completing) return;
    if (state.secondsLeft > 1) {
      set({ secondsLeft: state.secondsLeft - 1 });
      return;
    }
    get().completeCurrentSession();
  },
  completeCurrentSession: async () => {
    const state = get();
    if (state.completing) return;
    clearTimer();
    set({ isRunning: false, completing: true, secondsLeft: 0, error: null });

    if (state.settings.sound_enabled) playBeep();

    try {
      const session = await api.pomodoro.createSession({
        label: state.currentLabel,
        duration: durationMinutesForMode(state.mode, state.settings),
        type: state.mode,
        project_id: state.currentProjectId,
        topic_id: state.currentTopicId,
        started_at: state.sessionStartedAt?.toISOString() || new Date().toISOString(),
        completed: 1
      });

      let nextMode = 'focus';
      let nextSessionCount = state.sessionCount;
      let nextTotalTodayCount = state.totalTodayCount;

      if (state.mode === 'focus') {
        const completedInCycle = state.sessionCount + 1;
        nextTotalTodayCount += 1;
        if (completedInCycle >= Number(state.settings.sessions_before_long_break || 4)) {
          nextMode = 'long_break';
          nextSessionCount = 0;
        } else {
          nextMode = 'short_break';
          nextSessionCount = completedInCycle;
        }
      }

      set({
        mode: nextMode,
        secondsLeft: durationForMode(nextMode, state.settings),
        sessionCount: nextSessionCount,
        totalTodayCount: nextTotalTodayCount,
        sessionStartedAt: null,
        completing: false,
        lastSavedSession: session
      });

      await Promise.all([get().loadStats(), get().loadSessions({ page: 1, limit: 10 })]);
      return session;
    } catch (error) {
      set({ completing: false, error: error.message || 'Could not save pomodoro session' });
      return null;
    }
  }
}));
