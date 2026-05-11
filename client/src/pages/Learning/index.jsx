import { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';
import {
  BookOpen,
  Check,
  Clock,
  ExternalLink,
  Plus,
  SlidersHorizontal,
  Star,
  Trash2,
  X
} from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { BarChart } from '../../components/charts/BarChart';
import { DonutChart } from '../../components/charts/DonutChart';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { api } from '../../lib/api';
import { displayDate, todayIso } from '../../lib/formatters';
import { normalizeExternalUrl, safeExternalUrl } from '../../lib/safeUrl';
import { useLearning } from '../../hooks/useLearning';

const statuses = ['Not Started', 'In Progress', 'Completed', 'On Hold'];
const sourceTypes = ['YouTube', 'Udemy', 'Book', 'Documentation', 'Mentor', 'Other'];
const skillCategories = ['Frontend', 'Backend', 'DevOps', 'Design', 'Mobile', 'Soft Skills', 'Languages', 'Tools', 'Other'];
const skillLevels = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

const initialForm = {
  name: '',
  source_type: 'Documentation',
  source_url: '',
  status: 'Not Started',
  progress: 0,
  start_date: '',
  completed_date: '',
  rating: '',
  notes: '',
  tagText: ''
};

function statusVariant(status) {
  if (status === 'Completed') return 'positive';
  if (status === 'In Progress') return 'accent';
  if (status === 'On Hold') return 'warning';
  return 'neutral';
}

function hoursLabel(minutes = 0) {
  const hours = Number(minutes || 0) / 60;
  if (hours >= 1) return `${hours.toFixed(1)}h`;
  return `${Number(minutes || 0)}m`;
}

function StarRating({ value, onChange, compact = false }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((rating) => (
        <button
          key={rating}
          type="button"
          className={`grid ${compact ? 'h-6 w-6' : 'h-8 w-8'} place-items-center rounded-[var(--radius-sm)] text-[var(--warning)] hover:bg-[var(--bg-hover)]`}
          onClick={(event) => {
            event.stopPropagation();
            onChange?.(rating);
          }}
          aria-label={`Set rating ${rating}`}
        >
          <Star size={compact ? 15 : 18} fill={Number(value) >= rating ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

function MarkdownPane({ children }) {
  return (
    <div className="min-h-40 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm leading-6 text-[var(--text-secondary)] [&_a]:text-[var(--accent)] [&_code]:rounded [&_code]:bg-[var(--bg-base)] [&_code]:px-1 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-[var(--text-primary)]">
      <ReactMarkdown>{children || 'No notes yet.'}</ReactMarkdown>
    </div>
  );
}

function AddTopicModal({ open, onClose, onSubmit }) {
  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    if (open) setForm({ ...initialForm, start_date: todayIso() });
  }, [open]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Topic name is required');
      return;
    }
    if (Number(form.progress) < 0 || Number(form.progress) > 100) {
      toast.error('Progress must be between 0 and 100');
      return;
    }
    const sourceUrl = normalizeExternalUrl(form.source_url);
    if (form.source_url.trim() && !sourceUrl) {
      toast.error('Source URL must be a valid http or https URL');
      return;
    }

    try {
      await onSubmit({
        name: form.name.trim(),
        source_type: form.source_type || null,
        source_url: sourceUrl || null,
        status: form.status,
        progress: Number(form.progress),
        start_date: form.start_date || null,
        completed_date: form.status === 'Completed' ? form.completed_date || todayIso() : null,
        rating: form.rating ? Number(form.rating) : null,
        notes: form.notes,
        tags: form.tagText
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean)
      });
      toast.success('Learning topic added');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="Add Topic" onClose={onClose} width="max-w-3xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label>Topic name</label>
          <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="field">
            <label>Source type</label>
            <select className="input" value={form.source_type} onChange={(event) => update('source_type', event.target.value)}>
              {sourceTypes.map((source) => <option key={source} value={source}>{source}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Status</label>
            <select className="input" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Progress</label>
            <input className="input" type="number" min="0" max="100" value={form.progress} onChange={(event) => update('progress', event.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Source URL</label>
          <input className="input" value={form.source_url} onChange={(event) => update('source_url', event.target.value)} />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="field">
            <label>Start date</label>
            <input className="input" type="date" value={form.start_date} onChange={(event) => update('start_date', event.target.value)} />
          </div>
          <div className="field">
            <label>Completion date</label>
            <input className="input" type="date" value={form.completed_date} onChange={(event) => update('completed_date', event.target.value)} />
          </div>
          <div className="field">
            <label>Rating</label>
            <select className="input" value={form.rating} onChange={(event) => update('rating', event.target.value)}>
              <option value="">Unrated</option>
              {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Tags</label>
          <input className="input" value={form.tagText} onChange={(event) => update('tagText', event.target.value)} placeholder="react, architecture, testing" />
        </div>
        <div className="field">
          <label>Notes</label>
          <textarea className="input min-h-32 py-3" value={form.notes} onChange={(event) => update('notes', event.target.value)} />
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Add Topic</Button>
        </div>
      </form>
    </Modal>
  );
}

function SkillPromotionModal({ topic, open, onClose, onCreated }) {
  const [form, setForm] = useState({
    name: '',
    category: 'Frontend',
    level: 'Intermediate'
  });

  useEffect(() => {
    if (topic) {
      setForm({ name: topic.name || '', category: 'Frontend', level: 'Intermediate' });
    }
  }, [topic]);

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Skill name is required');
      return;
    }
    try {
      await api.skills.create({
        name: form.name.trim(),
        category: form.category,
        level: form.level,
        acquired_date: todayIso(),
        source_topic_id: topic.id
      });
      toast.success('Skill added');
      onCreated?.();
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="Topic marked as completed" onClose={onClose} width="max-w-lg">
      <form className="form-grid" onSubmit={submit}>
        <p className="text-sm leading-6 text-[var(--text-secondary)]">
          Add <span className="font-semibold text-[var(--text-primary)]">{topic?.name}</span> as a skill to your profile?
        </p>
        <div className="field">
          <label>Skill Name</label>
          <input className="input" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Category</label>
            <select className="input" value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}>
              {skillCategories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Level</label>
            <select className="input" value={form.level} onChange={(event) => setForm((current) => ({ ...current, level: event.target.value }))}>
              {skillLevels.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Skip</Button>
          <Button type="submit" icon={Check}>Add Skill</Button>
        </div>
      </form>
    </Modal>
  );
}

function TopicCard({ topic, detail, expanded, onExpand, onUpdate, onDelete, onAddTag, onRemoveTag }) {
  const [tagInput, setTagInput] = useState('');
  const [notesMode, setNotesMode] = useState('edit');
  const [notesDraft, setNotesDraft] = useState(topic.notes || '');
  const activeTopic = detail || topic;
  const sourceUrl = safeExternalUrl(activeTopic.source_url);

  useEffect(() => {
    setNotesDraft(activeTopic.notes || '');
  }, [activeTopic.id, activeTopic.notes]);

  async function submitTag(event) {
    event.preventDefault();
    if (!tagInput.trim()) return;
    await onAddTag(activeTopic.id, tagInput.trim());
    setTagInput('');
  }

  async function updateField(field, value) {
    await onUpdate(activeTopic, { [field]: value });
  }

  return (
    <Card className="overflow-hidden">
      <button className="w-full p-5 text-left" onClick={() => onExpand(topic.id)}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">{topic.name}</h2>
              <Badge variant="accent">{topic.source_type || 'Other'}</Badge>
              <Badge variant={statusVariant(topic.status)}>{topic.status}</Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(topic.tags || []).map((tag) => <Badge key={tag.id || tag.tag}>{tag.tag}</Badge>)}
              {!topic.tags?.length ? <span className="text-sm text-[var(--text-muted)]">No tags</span> : null}
            </div>
          </div>
          <div className="min-w-44">
            <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Progress</span>
              <span className="mono-number">{topic.progress || 0}%</span>
            </div>
            <ProgressBar value={topic.progress || 0} state={topic.status === 'Completed' ? 'positive' : 'neutral'} />
          </div>
        </div>
      </button>

      {expanded ? (
        <div className="grid gap-5 border-t border-[var(--border)] p-5">
          <div className="grid gap-4 lg:grid-cols-4">
            <div className="field">
              <label>Status</label>
              <select
                className="input"
                value={activeTopic.status}
                onChange={(event) => updateField('status', event.target.value)}
              >
                {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
            <div className="field lg:col-span-2">
              <label>Progress</label>
              <input
                type="range"
                min="0"
                max="100"
                value={activeTopic.progress || 0}
                onChange={(event) => updateField('progress', Number(event.target.value))}
                className="h-10 accent-[var(--accent)]"
              />
            </div>
            <div className="field">
              <label>Rating</label>
              <StarRating value={activeTopic.rating || 0} onChange={(rating) => updateField('rating', rating)} />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
                <Clock size={16} /> Total focus
              </div>
              <div className="mono-number mt-3 text-2xl font-semibold">{hoursLabel(activeTopic.pomodoro?.minutes)}</div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">{activeTopic.pomodoro?.sessions || 0} sessions</div>
            </div>
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
              <div className="text-sm font-semibold text-[var(--text-secondary)]">Start date</div>
              <div className="mt-3 text-lg font-semibold">{displayDate(activeTopic.start_date)}</div>
            </div>
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
              <div className="text-sm font-semibold text-[var(--text-secondary)]">Completion date</div>
              <div className="mt-3 text-lg font-semibold">{displayDate(activeTopic.completed_date)}</div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">Notes</h3>
                <div className="flex gap-2">
                  <Button variant={notesMode === 'edit' ? 'primary' : 'secondary'} onClick={() => setNotesMode('edit')}>Edit</Button>
                  <Button variant={notesMode === 'preview' ? 'primary' : 'secondary'} onClick={() => setNotesMode('preview')}>Preview</Button>
                </div>
              </div>
              {notesMode === 'edit' ? (
                <textarea
                  className="input min-h-56 py-3"
                  value={notesDraft}
                  onChange={(event) => setNotesDraft(event.target.value)}
                  onBlur={() => updateField('notes', notesDraft)}
                />
              ) : (
                <MarkdownPane>{notesDraft}</MarkdownPane>
              )}
            </div>

            <div className="grid content-start gap-4">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <h3 className="font-semibold">Source</h3>
                {sourceUrl ? (
                  <a className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]" href={sourceUrl} target="_blank" rel="noreferrer">
                    Open source <ExternalLink size={15} />
                  </a>
                ) : (
                  <p className="mt-3 text-sm text-[var(--text-secondary)]">No source link set.</p>
                )}
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <h3 className="font-semibold">Tags</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(activeTopic.tags || []).map((tag) => (
                    <span key={tag.id} className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-muted)] px-2 text-xs font-semibold text-[var(--accent)]">
                      {tag.tag}
                      <button className="grid h-5 w-5 place-items-center rounded hover:bg-[var(--bg-hover)]" onClick={() => onRemoveTag(tag.id)} aria-label={`Remove ${tag.tag}`}>
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
                <form className="mt-3 flex gap-2" onSubmit={submitTag}>
                  <input className="input" value={tagInput} onChange={(event) => setTagInput(event.target.value)} placeholder="Add tag" />
                  <Button type="submit" icon={Plus}>Add</Button>
                </form>
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <h3 className="font-semibold">Recent Sessions</h3>
                <div className="mt-3 grid gap-2">
                  {(activeTopic.recent_sessions || []).map((session) => (
                    <div key={session.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-sm">
                      <div className="font-semibold">{session.label || 'Focus session'}</div>
                      <div className="mt-1 text-xs text-[var(--text-muted)]">{displayDate(session.started_at)} | {session.duration} min</div>
                    </div>
                  ))}
                  {!activeTopic.recent_sessions?.length ? <div className="text-sm text-[var(--text-secondary)]">No linked pomodoros yet.</div> : null}
                </div>
              </div>
              <Button variant="danger" icon={Trash2} onClick={() => onDelete(activeTopic)}>Delete Topic</Button>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export default function Learning() {
  const [tab, setTab] = useState('dashboard');
  const [filters, setFilters] = useState({ status: '', source_type: '', rating: '', tag: '', sort: 'created' });
  const [modalOpen, setModalOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [details, setDetails] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [promotionTopic, setPromotionTopic] = useState(null);
  const learning = useLearning(filters);

  useEffect(() => {
    if (learning.error) toast.error(learning.error);
  }, [learning.error]);

  const allTags = useMemo(() => {
    const tags = learning.topics.flatMap((topic) => topic.tags || []).map((tag) => tag.tag);
    return [...new Set(tags)].sort((a, b) => a.localeCompare(b));
  }, [learning.topics]);

  async function createTopic(body) {
    await learning.createTopic(body);
    await learning.reload();
  }

  async function expandTopic(id) {
    setExpandedId((current) => (Number(current) === Number(id) ? null : id));
    if (!details[id]) {
      try {
        const detail = await api.learning.get(id);
        setDetails((current) => ({ ...current, [id]: detail }));
      } catch (error) {
        toast.error(error.message);
      }
    }
  }

  async function refreshTopic(id) {
    const [detail] = await Promise.all([api.learning.get(id), learning.reload()]);
    setDetails((current) => ({ ...current, [id]: detail }));
    return detail;
  }

  async function updateTopic(topic, body) {
    const wasCompleted = topic.status === 'Completed';
    try {
      const updated = await learning.updateTopic(topic.id, body);
      setDetails((current) => ({ ...current, [topic.id]: updated }));
      await learning.reload();
      if (body.status === 'Completed' && !wasCompleted) setPromotionTopic(updated);
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function addTag(topicId, tag) {
    try {
      await learning.addTag(topicId, { tag });
      await refreshTopic(topicId);
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function removeTag(tagId) {
    try {
      await learning.removeTag(tagId);
      if (expandedId) await refreshTopic(expandedId);
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await learning.deleteTopic(deleteTarget.id);
      toast.success('Learning topic deleted');
      setDeleteTarget(null);
      setExpandedId(null);
      await learning.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <PageWrapper
      title="Learning"
      subtitle="Track courses, books, docs, and the focus time attached to each topic."
      action={<Button icon={Plus} onClick={() => setModalOpen(true)}>Add Topic</Button>}
    >
      <div className="flex flex-wrap gap-2">
        {['dashboard', 'topics'].map((item) => (
          <Button
            key={item}
            variant={tab === item ? 'primary' : 'secondary'}
            onClick={() => setTab(item)}
          >
            {item === 'dashboard' ? 'Dashboard' : 'All Topics'}
          </Button>
        ))}
      </div>

      {tab === 'dashboard' ? (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Card className="p-5">
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Completed this month</div>
              <div className="mono-number mt-3 text-3xl font-semibold">{learning.stats.completedThisMonth}</div>
            </Card>
            <Card className="p-5">
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Total learning hours</div>
              <div className="mono-number mt-3 text-3xl font-semibold">{learning.stats.totalHours}</div>
            </Card>
            <Card className="p-5">
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">In progress</div>
              <div className="mono-number mt-3 text-3xl font-semibold">{learning.stats.inProgress.length}</div>
            </Card>
          </div>

          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <BookOpen size={18} className="text-[var(--accent)]" />
              <h2 className="font-semibold">In Progress</h2>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              {learning.stats.inProgress.map((topic) => (
                <div key={topic.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{topic.name}</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Badge variant="accent">{topic.source_type || 'Other'}</Badge>
                        {topic.rating ? <Badge variant="warning">{topic.rating}/5</Badge> : null}
                      </div>
                    </div>
                    <div className="mono-number text-sm text-[var(--text-secondary)]">{hoursLabel(topic.pomodoro?.minutes)}</div>
                  </div>
                  <div className="mt-4">
                    <div className="mb-2 flex justify-between text-xs text-[var(--text-secondary)]">
                      <span>Progress</span>
                      <span>{topic.progress || 0}%</span>
                    </div>
                    <ProgressBar value={topic.progress || 0} />
                  </div>
                </div>
              ))}
              {!learning.stats.inProgress.length ? (
                <div className="text-sm text-[var(--text-secondary)]">No topics are currently in progress.</div>
              ) : null}
            </div>
          </Card>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-5">
              <div className="mb-3 font-semibold">By Source Type</div>
              {learning.stats.bySourceType.length ? (
                <BarChart data={learning.stats.bySourceType} valueFormatter={(value) => `${value} topics`} labelKey="name" />
              ) : (
                <div className="text-sm text-[var(--text-secondary)]">No source data yet.</div>
              )}
            </Card>
            <Card className="p-5">
              <div className="mb-3 font-semibold">Status Distribution</div>
              {learning.stats.byStatus.length ? (
                <DonutChart data={learning.stats.byStatus} valueFormatter={(value) => `${value} topics`} />
              ) : (
                <div className="text-sm text-[var(--text-secondary)]">No status data yet.</div>
              )}
            </Card>
          </div>
        </>
      ) : (
        <>
          <Card className="p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
              <SlidersHorizontal size={16} />
              Filters
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
              <select className="input" value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}>
                <option value="">All statuses</option>
                {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
              <select className="input" value={filters.source_type} onChange={(event) => setFilters((current) => ({ ...current, source_type: event.target.value }))}>
                <option value="">All sources</option>
                {sourceTypes.map((source) => <option key={source} value={source}>{source}</option>)}
              </select>
              <select className="input" value={filters.rating} onChange={(event) => setFilters((current) => ({ ...current, rating: event.target.value }))}>
                <option value="">Any rating</option>
                {[1, 2, 3, 4, 5].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
              </select>
              <select className="input" value={filters.tag} onChange={(event) => setFilters((current) => ({ ...current, tag: event.target.value }))}>
                <option value="">All tags</option>
                {allTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
              </select>
              <select className="input" value={filters.sort} onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value }))}>
                <option value="created">Created date</option>
                <option value="progress">Progress</option>
                <option value="name">Name</option>
              </select>
              <Button variant="secondary" onClick={() => setFilters({ status: '', source_type: '', rating: '', tag: '', sort: 'created' })}>Clear</Button>
            </div>
          </Card>

          <div className="grid gap-4">
            {learning.topics.map((topic) => (
              <TopicCard
                key={topic.id}
                topic={topic}
                detail={details[topic.id]}
                expanded={Number(expandedId) === Number(topic.id)}
                onExpand={expandTopic}
                onUpdate={updateTopic}
                onDelete={setDeleteTarget}
                onAddTag={addTag}
                onRemoveTag={removeTag}
              />
            ))}
            {!learning.topics.length ? (
              <Card className="p-8 text-center text-sm text-[var(--text-secondary)]">No learning topics match the current filters.</Card>
            ) : null}
          </div>
        </>
      )}

      <AddTopicModal open={modalOpen} onClose={() => setModalOpen(false)} onSubmit={createTopic} />
      <SkillPromotionModal
        open={Boolean(promotionTopic)}
        topic={promotionTopic}
        onClose={() => setPromotionTopic(null)}
        onCreated={() => learning.reload().catch(() => {})}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Learning Topic"
        message="This topic will be soft deleted and hidden from learning views. Linked sessions stay in history."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageWrapper>
  );
}
