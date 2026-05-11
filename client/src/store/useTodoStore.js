import { create } from 'zustand';
import { api } from '../lib/api';
import { todayIso } from '../lib/formatters';

export const useTodoStore = create((set, get) => ({
  selectedDate: todayIso(),
  todos: [],
  recurring: [],
  stats: {
    thisWeek: [],
    thisMonth: { completed: 0, total: 0, rate: 0 },
    avgCompletion: 0,
    bestDayOfWeek: null,
    streak: 0
  },
  loading: false,
  setSelectedDate: (selectedDate) => set({ selectedDate }),
  spawnRecurring: async () => api.todos.spawnRecurring(),
  loadTodos: async (date = get().selectedDate) => {
    const todos = await api.todos.list(date);
    set({ todos, selectedDate: date });
    return todos;
  },
  createTodo: async (body) => {
    const result = await api.todos.create(body);
    const date = body.date || get().selectedDate;
    await Promise.all([get().loadTodos(date), get().loadRecurring(), get().loadStats()]);
    return result;
  },
  updateTodo: async (id, body) => {
    const result = await api.todos.update(id, body);
    await Promise.all([get().loadTodos(get().selectedDate), get().loadStats()]);
    return result;
  },
  deleteTodo: async (id) => {
    const result = await api.todos.remove(id);
    await Promise.all([get().loadTodos(get().selectedDate), get().loadStats()]);
    return result;
  },
  carryToTomorrow: async (id) => {
    const result = await api.todos.update(id, { action: 'carry' });
    await Promise.all([get().loadTodos(get().selectedDate), get().loadStats()]);
    return result;
  },
  loadRecurring: async () => {
    const recurring = await api.todos.recurring();
    set({ recurring });
    return recurring;
  },
  createRecurring: async (body) => {
    const recurring = await api.todos.createRecurring(body);
    await get().loadRecurring();
    return recurring;
  },
  updateRecurring: async (id, body) => {
    const recurring = await api.todos.updateRecurring(id, body);
    await get().loadRecurring();
    return recurring;
  },
  deleteRecurring: async (id) => {
    const result = await api.todos.deleteRecurring(id);
    await get().loadRecurring();
    return result;
  },
  loadStats: async () => {
    const stats = await api.todos.stats();
    set({ stats });
    return stats;
  }
}));
