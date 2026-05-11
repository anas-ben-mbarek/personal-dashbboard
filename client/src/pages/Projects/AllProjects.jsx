import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { api } from '../../lib/api';
import { currency } from '../../lib/formatters';
import { normalizeExternalUrl } from '../../lib/safeUrl';
import { useProjects } from '../../hooks/useProjects';
import { useProjectStore } from '../../store/useProjectStore';
import {
  categoryOptions,
  deadlineInfo,
  priorityOptions,
  priorityVariant,
  projectActive,
  statusOptions,
  statusVariant
} from './projectUtils';

const initialFilters = {
  status: '',
  category: '',
  priority: '',
  client_id: '',
  tags: [],
  sort: 'created'
};

const initialForm = {
  name: '',
  description: '',
  status: 'Planning',
  priority: 'Medium',
  category: 'Personal',
  client_id: '',
  client_name: '',
  revenue: '',
  start_date: '',
  deadline: '',
  repo_url: '',
  live_url: ''
};

function NewProjectModal({ open, clients, onClose, onSubmit }) {
  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    if (open) setForm(initialForm);
  }, [open]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Project name is required');
      return;
    }
    if (form.category === 'Freelance' && form.revenue && !Number.isFinite(Number(form.revenue))) {
      toast.error('Revenue must be a number');
      return;
    }
    const repoUrl = normalizeExternalUrl(form.repo_url);
    const liveUrl = normalizeExternalUrl(form.live_url);
    if (form.repo_url.trim() && !repoUrl) {
      toast.error('Repo URL must be a valid http or https URL');
      return;
    }
    if (form.live_url.trim() && !liveUrl) {
      toast.error('Live URL must be a valid http or https URL');
      return;
    }

    try {
      await onSubmit({
        ...form,
        name: form.name.trim(),
        client_id: form.client_id || null,
        revenue: form.category === 'Freelance' && form.revenue !== '' ? Number(form.revenue) : null,
        client_name: null,
        repo_url: repoUrl,
        live_url: liveUrl
      });
      toast.success('Project created');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="New Project" onClose={onClose} width="max-w-3xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label>Name</label>
          <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} />
        </div>
        <div className="field">
          <label>Description</label>
          <textarea className="input min-h-28 py-3" value={form.description} onChange={(event) => update('description', event.target.value)} />
        </div>
        <div className="field">
          <label>Client</label>
          <select className="input" value={form.client_id} onChange={(event) => update('client_id', event.target.value)}>
            <option value="">No client linked</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="field">
            <label>Status</label>
            <select className="input" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Priority</label>
            <select className="input" value={form.priority} onChange={(event) => update('priority', event.target.value)}>
              {priorityOptions.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Category</label>
            <select className="input" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
        </div>
        {form.category === 'Freelance' ? (
          <div className="grid gap-4 md:grid-cols-1">
            <div className="field">
              <label>Revenue</label>
              <input className="input" type="number" min="0" step="0.01" value={form.revenue} onChange={(event) => update('revenue', event.target.value)} />
            </div>
          </div>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Start Date</label>
            <input className="input" type="date" value={form.start_date} onChange={(event) => update('start_date', event.target.value)} />
          </div>
          <div className="field">
            <label>Deadline</label>
            <input className="input" type="date" value={form.deadline} onChange={(event) => update('deadline', event.target.value)} />
          </div>
          <div className="field">
            <label>Repo URL</label>
            <input className="input" value={form.repo_url} onChange={(event) => update('repo_url', event.target.value)} />
          </div>
          <div className="field">
            <label>Live URL</label>
            <input className="input" value={form.live_url} onChange={(event) => update('live_url', event.target.value)} />
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Create Project</Button>
        </div>
      </form>
    </Modal>
  );
}

function ProjectCard({ project }) {
  const deadline = deadlineInfo(project.deadline, project.status);
  return (
    <Link to={`/projects/${project.id}`}>
      <Card interactive className="h-full p-5">
        <div className="flex h-full flex-col gap-4">
          <div>
            <h2 className="text-lg font-semibold">{project.name}</h2>
            {project.category === 'Freelance' && project.client_name ? (
              <div className="mt-1 text-sm text-[var(--text-secondary)]">{project.client_name}</div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={statusVariant(project.status)}>{project.status}</Badge>
            <Badge variant={priorityVariant(project.priority)}>{project.priority}</Badge>
            <Badge>{project.category}</Badge>
            {project.deadline ? <Badge variant={deadline.variant}>{deadline.label}</Badge> : null}
          </div>
          {project.description ? (
            <p className="line-clamp-3 text-sm leading-6 text-[var(--text-secondary)]">{project.description}</p>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">No description</p>
          )}
          <div className="mt-auto flex flex-wrap gap-2">
            {(project.tags || []).map((tag) => (
              <Badge key={tag} variant="accent">{tag}</Badge>
            ))}
            {project.category === 'Freelance' && project.revenue ? <Badge variant="positive">{currency(project.revenue)}</Badge> : null}
          </div>
        </div>
      </Card>
    </Link>
  );
}

export default function AllProjects() {
  const [filters, setFilters] = useState(initialFilters);
  const [allTags, setAllTags] = useState([]);
  const [clients, setClients] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const createProject = useProjectStore((state) => state.createProject);
  const loadProjects = useProjectStore((state) => state.loadProjects);
  const query = {
    status: filters.status,
    category: filters.category,
    priority: filters.priority,
    client_id: filters.client_id,
    tag: filters.tags.join(','),
    sort: filters.sort
  };
  const projects = useProjects(query);

  useEffect(() => {
    api.projects
      .list({ sort: 'created' })
      .then((rows) => {
        setAllTags([...new Set(rows.flatMap((project) => project.tags || []))].sort());
      })
      .catch((error) => toast.error(error.message));
  }, [projects.length]);

  useEffect(() => {
    api.clients
      .list()
      .then(setClients)
      .catch((error) => toast.error(error.message));
  }, []);

  const activeCount = projects.filter(projectActive).length;

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  function toggleTag(tag) {
    setFilters((current) => ({
      ...current,
      tags: current.tags.includes(tag)
        ? current.tags.filter((item) => item !== tag)
        : [...current.tags, tag]
    }));
  }

  async function submitProject(body) {
    await createProject(body);
    await loadProjects(query);
  }

  return (
    <PageWrapper
      title={`${activeCount} active projects`}
      subtitle="Filtered project grid with live deadline state."
      action={<Button icon={Plus} onClick={() => setModalOpen(true)}>New Project</Button>}
    >
      <Card className="p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
          <SlidersHorizontal size={16} />
          Filters
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <select className="input" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
            <option value="">All statuses</option>
            {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
          <select className="input" value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
            <option value="">All categories</option>
            {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <select className="input" value={filters.priority} onChange={(event) => updateFilter('priority', event.target.value)}>
            <option value="">All priorities</option>
            {priorityOptions.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
          </select>
          <select className="input" value={filters.client_id} onChange={(event) => updateFilter('client_id', event.target.value)}>
            <option value="">All clients</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
          <select className="input" value={filters.sort} onChange={(event) => updateFilter('sort', event.target.value)}>
            <option value="deadline">Deadline asc</option>
            <option value="created">Created desc</option>
            <option value="priority">Priority</option>
          </select>
          <Button variant="secondary" onClick={() => setFilters(initialFilters)}>Clear</Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {allTags.map((tag) => (
            <button
              key={tag}
              className={`h-8 rounded-[var(--radius-sm)] border px-3 text-xs font-semibold transition ${
                filters.tags.includes(tag)
                  ? 'border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
              onClick={() => toggleTag(tag)}
            >
              {tag}
            </button>
          ))}
          {!allTags.length ? <span className="text-sm text-[var(--text-secondary)]">No tags yet.</span> : null}
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
      </div>
      {!projects.length ? (
        <Card className="p-8 text-center text-sm text-[var(--text-secondary)]">No projects match the current filters.</Card>
      ) : null}

      <NewProjectModal open={modalOpen} clients={clients} onClose={() => setModalOpen(false)} onSubmit={submitProject} />
    </PageWrapper>
  );
}
