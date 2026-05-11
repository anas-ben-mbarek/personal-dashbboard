import { useEffect } from 'react';
import { useProjectStore } from '../store/useProjectStore';

export function useProjects(params) {
  const projects = useProjectStore((state) => state.projects);
  const loadProjects = useProjectStore((state) => state.loadProjects);

  useEffect(() => {
    loadProjects(params).catch(() => {});
  }, [loadProjects, JSON.stringify(params || {})]);

  return projects;
}
