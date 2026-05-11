import { useEffect } from 'react';
import { useTodoStore } from '../store/useTodoStore';

export function useTodos(date) {
  const todos = useTodoStore((state) => state.todos);
  const loadTodos = useTodoStore((state) => state.loadTodos);

  useEffect(() => {
    loadTodos(date).catch(() => {});
  }, [loadTodos, date]);

  return todos;
}
