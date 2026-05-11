import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import toast from 'react-hot-toast';
import { Archive, Check, ExternalLink, Github, NotebookText, Plus, Trash2, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { api } from '../../lib/api';
import { currency, displayDate } from '../../lib/formatters';
import { normalizeExternalUrl, safeExternalUrl } from '../../lib/safeUrl';
import { useProjectStore } from '../../store/useProjectStore';
import {
  categoryOptions,
  deadlineInfo,
  minutesLabel,
  priorityOptions,
  priorityVariant,
  statusOptions,
  statusVariant
} from './projectUtils';

function previewMarkdown(text = '') {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const html = escaped
    .replace(/^### (.*)$/gm, '<h3>$1</h3>')
    .replace(/^## (.*)$/gm, '<h2>$1</h2>')
    .replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br />');
  return DOMPurify.sanitize(html);
}

function Field({ label, children }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  );
}

function noteSnippet(text = '') {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (!compact) return 'No content';
  return compact.length > 90 ? `${compact.slice(0, 90)}...` : compact;
}

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const project = useProjectStore((state) => state.currentProject);
  const loadProject = useProjectStore((state) => state.loadProject);
  const updateProject = useProjectStore((state) => state.updateProject);
  const archiveProject = useProjectStore((state) => state.archiveProject);
  const addMilestone = useProjectStore((state) => state.addMilestone);
  const updateMilestone = useProjectStore((state) => state.updateMilestone);
  const deleteMilestone = useProjectStore((state) => state.deleteMilestone);
  const [draft, setDraft] = useState(null);
  const [tagInput, setTagInput] = useState('');
  const [milestoneForm, setMilestoneForm] = useState({ title: '', due_date: '' });
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [projectNotes, setProjectNotes] = useState([]);
  const [clients, setClients] = useState([]);

  useEffect(() => {
    loadProject(id).catch((error) => toast.error(error.message));
  }, [id, loadProject]);

  useEffect(() => {
    api.notes
      .byProject(id)
      .then(setProjectNotes)
      .catch((error) => toast.error(error.message));
  }, [id]);

  useEffect(() => {
    api.clients
      .list()
      .then(setClients)
      .catch((error) => toast.error(error.message));
  }, []);

  useEffect(() => {
    if (project && Number(project.id) === Number(id)) setDraft(project);
  }, [project, id]);

  const milestoneProgress = useMemo(() => {
    const milestones = project?.milestones || [];
    const done = milestones.filter((milestone) => milestone.status === 'done').length;
    return { done, total: milestones.length };
  }, [project]);

  if (!draft || !project || Number(project.id) !== Number(id)) {
    return (
      <PageWrapper title="Project" subtitle="Loading project details.">
        <Card className="p-6 text-sm text-[var(--text-secondary)]">Loading...</Card>
      </PageWrapper>
    );
  }

  function setField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function commitField(field, value) {
    let normalized = value === '' ? null : value;
    if (['repo_url', 'live_url'].includes(field)) {
      normalized = normalizeExternalUrl(value);
      if (value.trim() && !normalized) {
        toast.error(`${field} must be a valid http or https URL`);
        setField(field, project[field] ?? '');
        return;
      }
      normalized = normalized || null;
    }
    if ((project[field] ?? null) === normalized) return;
    try {
      await updateProject(project.id, { [field]: normalized });
    } catch (error) {
      toast.error(error.message);
      setField(field, project[field] ?? '');
    }
  }

  async function commitNumber(field, value) {
    const normalized = value === '' || value === null ? null : Number(value);
    if (normalized !== null && !Number.isFinite(normalized)) {
      toast.error(`${field} must be a number`);
      setField(field, project[field] ?? '');
      return;
    }
    await commitField(field, normalized);
  }

  async function addTag(event) {
    event.preventDefault();
    const tag = tagInput.trim();
    if (!tag) return;
    const tags = [...new Set([...(project.tags || []), tag])];
    try {
      await updateProject(project.id, { tags });
      setTagInput('');
    } catch (error) {
      toast.error(error.message);
    }
  }

  const repoUrl = safeExternalUrl(project.repo_url);
  const liveUrl = safeExternalUrl(project.live_url);

  async function removeTag(tag) {
    try {
      await updateProject(project.id, { tags: (project.tags || []).filter((item) => item !== tag) });
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function submitMilestone(event) {
    event.preventDefault();
    if (!milestoneForm.title.trim()) {
      toast.error('Milestone title is required');
      return;
    }
    try {
      await addMilestone(project.id, {
        title: milestoneForm.title.trim(),
        due_date: milestoneForm.due_date || null
      });
      setMilestoneForm({ title: '', due_date: '' });
      toast.success('Milestone added');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function toggleMilestone(milestone) {
    try {
      await updateMilestone(milestone.id, {
        status: milestone.status === 'done' ? 'pending' : 'done'
      });
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function confirmDeleteMilestone() {
    if (!deleteTarget) return;
    try {
      await deleteMilestone(deleteTarget.id);
      toast.success('Milestone deleted');
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function confirmArchive() {
    try {
      await archiveProject(project.id);
      toast.success('Project archived');
      navigate('/projects/all');
    } catch (error) {
      toast.error(error.message);
    }
  }

  const deadline = deadlineInfo(project.deadline, project.status);

  return (
    <PageWrapper
      title=""
      action={<Button variant="danger" icon={Archive} onClick={() => setArchiveOpen(true)}>Archive</Button>}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(300px,3fr)]">
        <div className="grid gap-5">
          <Card className="p-5">
            <input
              className="w-full border-0 bg-transparent text-3xl font-semibold text-[var(--text-primary)] outline-none"
              value={draft.name || ''}
              onChange={(event) => setField('name', event.target.value)}
              onBlur={(event) => commitField('name', event.target.value)}
            />
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <Field label="Status">
                <select
                  className="input"
                  value={draft.status}
                  onChange={(event) => {
                    setField('status', event.target.value);
                    commitField('status', event.target.value);
                  }}
                >
                  {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </Field>
              <Field label="Priority">
                <select
                  className="input"
                  value={draft.priority}
                  onChange={(event) => {
                    setField('priority', event.target.value);
                    commitField('priority', event.target.value);
                  }}
                >
                  {priorityOptions.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
                </select>
              </Field>
              <Field label="Category">
                <select
                  className="input"
                  value={draft.category}
                  onChange={(event) => {
                    setField('category', event.target.value);
                    commitField('category', event.target.value);
                  }}
                >
                  {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant={statusVariant(project.status)}>{project.status}</Badge>
              <Badge variant={priorityVariant(project.priority)}>{project.priority}</Badge>
              {project.deadline ? <Badge variant={deadline.variant}>{deadline.label}</Badge> : null}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Description</h2>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <textarea
                className="input min-h-64 py-3"
                value={draft.description || ''}
                onChange={(event) => setField('description', event.target.value)}
                onBlur={(event) => commitField('description', event.target.value)}
              />
              <div
                className="min-h-64 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm leading-6 text-[var(--text-secondary)] [&_code]:rounded [&_code]:bg-[var(--bg-base)] [&_code]:px-1 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:font-semibold [&_strong]:text-[var(--text-primary)]"
                dangerouslySetInnerHTML={{ __html: previewMarkdown(draft.description || 'No description') }}
              />
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Tags</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {(project.tags || []).map((tag) => (
                <span key={tag} className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-muted)] px-2 text-xs font-semibold text-[var(--accent)]">
                  {tag}
                  <button className="grid h-5 w-5 place-items-center rounded hover:bg-[var(--bg-hover)]" onClick={() => removeTag(tag)} aria-label={`Remove ${tag}`}>
                    <X size={13} />
                  </button>
                </span>
              ))}
              {!project.tags?.length ? <span className="text-sm text-[var(--text-secondary)]">No tags yet.</span> : null}
            </div>
            <form className="mt-4 flex gap-2" onSubmit={addTag}>
              <input className="input" value={tagInput} onChange={(event) => setTagInput(event.target.value)} placeholder="Add tag" />
              <Button type="submit" icon={Plus}>Add</Button>
            </form>
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-semibold">Milestones</h2>
              <span className="text-sm text-[var(--text-secondary)]">{milestoneProgress.done}/{milestoneProgress.total} milestones done</span>
            </div>
            <form className="mb-4 grid gap-3 md:grid-cols-[1fr_180px_auto]" onSubmit={submitMilestone}>
              <input className="input" value={milestoneForm.title} onChange={(event) => setMilestoneForm((current) => ({ ...current, title: event.target.value }))} placeholder="Milestone title" />
              <input className="input" type="date" value={milestoneForm.due_date} onChange={(event) => setMilestoneForm((current) => ({ ...current, due_date: event.target.value }))} />
              <Button type="submit" icon={Plus}>Add</Button>
            </form>
            <div className="grid gap-3">
              {(project.milestones || []).map((milestone) => (
                <div key={milestone.id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                  <button
                    className={`grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] border ${
                      milestone.status === 'done'
                        ? 'border-[var(--positive-border)] bg-[var(--positive-muted)] text-[var(--positive)]'
                        : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                    }`}
                    onClick={() => toggleMilestone(milestone)}
                    aria-label="Toggle milestone"
                  >
                    {milestone.status === 'done' ? <Check size={17} /> : null}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={milestone.status === 'done' ? 'line-through text-[var(--text-muted)]' : 'font-semibold'}>{milestone.title}</div>
                    {milestone.due_date ? <div className="mt-1 text-xs text-[var(--text-muted)]">{displayDate(milestone.due_date)}</div> : null}
                  </div>
                  <Button variant="ghost" icon={Trash2} onClick={() => setDeleteTarget(milestone)} />
                </div>
              ))}
              {!project.milestones?.length ? <div className="text-sm text-[var(--text-secondary)]">No milestones yet.</div> : null}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Status Timeline</h2>
            <div className="mt-4 grid gap-3">
              {(project.status_log || []).map((entry) => (
                <div key={entry.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--text-secondary)]">
                  <span className="text-[var(--text-primary)]">{entry.from_status || 'Created'}</span>
                  <span> to </span>
                  <span className="text-[var(--text-primary)]">{entry.to_status}</span>
                  <span className="ml-2 text-[var(--text-muted)]">{displayDate(entry.changed_at)}</span>
                </div>
              ))}
              {!project.status_log?.length ? <div className="text-sm text-[var(--text-secondary)]">No status changes yet.</div> : null}
            </div>
          </Card>
        </div>

        <div className="grid content-start gap-5">
          <Card className="p-5">
            <h2 className="font-semibold">Project Fields</h2>
            <div className="mt-4 grid gap-4">
              <Field label="Client">
                <select
                  className="input"
                  value={draft.client_id || ''}
                  onChange={(event) => {
                    setField('client_id', event.target.value);
                    commitField('client_id', event.target.value || null);
                  }}
                >
                  <option value="">No client linked</option>
                  {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
                </select>
              </Field>
              {draft.category === 'Freelance' ? (
                <>
                  <Field label="Revenue">
                    <input className="input" type="number" min="0" step="0.01" value={draft.revenue ?? ''} onChange={(event) => setField('revenue', event.target.value)} onBlur={(event) => commitNumber('revenue', event.target.value)} />
                  </Field>
                  <div className="mono-number text-lg font-semibold text-[var(--positive)]">{currency(project.revenue)}</div>
                </>
              ) : null}
              <Field label="Start date">
                <input className="input" type="date" value={draft.start_date || ''} onChange={(event) => setField('start_date', event.target.value)} onBlur={(event) => commitField('start_date', event.target.value)} />
              </Field>
              <Field label="Deadline">
                <input className="input" type="date" value={draft.deadline || ''} onChange={(event) => setField('deadline', event.target.value)} onBlur={(event) => commitField('deadline', event.target.value)} />
              </Field>
              <Field label="Repo URL">
                <input className="input" value={draft.repo_url || ''} onChange={(event) => setField('repo_url', event.target.value)} onBlur={(event) => commitField('repo_url', event.target.value)} />
              </Field>
              <Field label="Live URL">
                <input className="input" value={draft.live_url || ''} onChange={(event) => setField('live_url', event.target.value)} onBlur={(event) => commitField('live_url', event.target.value)} />
              </Field>
              <div className="grid gap-2">
                {repoUrl ? (
                  <a className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]" href={repoUrl} target="_blank" rel="noreferrer">
                    <Github size={16} /> Repository
                  </a>
                ) : null}
                {liveUrl ? (
                  <a className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]" href={liveUrl} target="_blank" rel="noreferrer">
                    <ExternalLink size={16} /> Live Site
                  </a>
                ) : null}
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Focus Time</h2>
            <div className="mono-number mt-4 text-3xl font-semibold">{minutesLabel(project.pomodoro?.minutes || 0)}</div>
            <div className="mt-1 text-sm text-[var(--text-secondary)]">{project.pomodoro?.sessions || 0} focus sessions</div>
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Recent Pomodoros</h2>
            <div className="mt-4 grid gap-3">
              {(project.pomodoro?.recent_sessions || []).map((session) => (
                <div key={session.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                  <div className="font-semibold">{session.label || session.type}</div>
                  <div className="mt-1 text-xs text-[var(--text-muted)]">{displayDate(session.started_at)} · {session.duration} min</div>
                </div>
              ))}
              {!project.pomodoro?.recent_sessions?.length ? <div className="text-sm text-[var(--text-secondary)]">No linked sessions yet.</div> : null}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Linked Notes</h2>
              <Link className="text-sm font-semibold text-[var(--accent)]" to="/notes">Open Notes</Link>
            </div>
            <div className="mt-4 grid gap-3">
              {projectNotes.map((note) => (
                <div key={note.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                  <div className="flex items-center gap-2 font-semibold">
                    <NotebookText size={15} className="text-[var(--accent)]" />
                    {note.title}
                  </div>
                  <div className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">{noteSnippet(note.content)}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(note.tags || []).map((tag) => <Badge key={tag.id} variant="accent">{tag.tag}</Badge>)}
                  </div>
                </div>
              ))}
              {!projectNotes.length ? <div className="text-sm text-[var(--text-secondary)]">No notes are attached to this project yet.</div> : null}
            </div>
          </Card>

          <Link to="/projects/all">
            <Button variant="secondary" className="w-full">Back to Projects</Button>
          </Link>
        </div>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive Project"
        message="This project will be archived with a timestamp and hidden from active project views."
        confirmLabel="Archive"
        onConfirm={confirmArchive}
        onCancel={() => setArchiveOpen(false)}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Milestone"
        message="This milestone will be soft deleted and removed from the visible checklist."
        confirmLabel="Delete"
        onConfirm={confirmDeleteMilestone}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageWrapper>
  );
}
