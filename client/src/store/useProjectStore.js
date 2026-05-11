import { create } from 'zustand';
import { api } from '../lib/api';

export const useProjectStore = create((set, get) => ({
  projects: [],
  currentProject: null,
  stats: {
    summary: { active: 0, blocked: 0, doneThisMonth: 0, overdue: 0 },
    blockedProjects: [],
    overdueProjects: [],
    upcomingDeadlines: [],
    timeByProject: [],
    revenue: 0,
    statusDistribution: []
  },
  loading: false,
  loadProjects: async (params = {}) => {
    const projects = await api.projects.list(params);
    set({ projects });
    return projects;
  },
  loadProject: async (id) => {
    const project = await api.projects.get(id);
    set({ currentProject: project });
    return project;
  },
  createProject: async (body) => {
    const project = await api.projects.create(body);
    set((state) => ({ projects: [project, ...state.projects] }));
    return project;
  },
  updateProject: async (id, body) => {
    const project = await api.projects.update(id, body);
    set((state) => ({
      currentProject: Number(state.currentProject?.id) === Number(id) ? project : state.currentProject,
      projects: state.projects.map((item) => (Number(item.id) === Number(id) ? project : item))
    }));
    return project;
  },
  archiveProject: async (id) => {
    const result = await api.projects.archive(id);
    set((state) => ({
      projects: state.projects.filter((project) => Number(project.id) !== Number(id)),
      currentProject: Number(state.currentProject?.id) === Number(id) ? null : state.currentProject
    }));
    return result;
  },
  loadStats: async () => {
    const stats = await api.projects.stats();
    set({ stats });
    return stats;
  },
  addMilestone: async (projectId, body) => {
    const milestone = await api.projects.createMilestone(projectId, body);
    await get().loadProject(projectId);
    return milestone;
  },
  updateMilestone: async (id, body) => {
    const milestone = await api.projects.updateMilestone(id, body);
    const projectId = get().currentProject?.id;
    if (projectId) await get().loadProject(projectId);
    return milestone;
  },
  deleteMilestone: async (id) => {
    const result = await api.projects.deleteMilestone(id);
    const projectId = get().currentProject?.id;
    if (projectId) await get().loadProject(projectId);
    return result;
  }
}));
