import { useEffect, useState } from 'react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import { Archive, ExternalLink, Lightbulb, Link as LinkIcon, Plus, Star, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { useIdeas } from '../../hooks/useIdeas';
import { normalizeExternalUrl, safeExternalUrl } from '../../lib/safeUrl';

const statuses = ['Raw Idea', 'Researching', 'Validated', 'Rejected', 'Converted to Project'];
const categories = ['App', 'Business', 'Content', 'Tool', 'Feature', 'Other'];

const initialForm = {
  title: '',
  description: '',
  problem_solved: '',
  status: 'Raw Idea',
  category: 'App',
  excitement: 3,
  reference_links: [],
  notes: ''
};

function statusVariant(status) {
  if (status === 'Converted to Project' || status === 'Validated') return 'positive';
  if (status === 'Researching') return 'accent';
  if (status === 'Rejected') return 'negative';
  return 'neutral';
}

function relativeDate(value) {
  if (!value) return 'Unknown date';
  return `${formatDistanceToNow(parseISO(value), { addSuffix: true })}`;
}

function isUrl(value) {
  return Boolean(normalizeExternalUrl(value));
}

function Stars({ value, onChange }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((rating) => (
        <button
          key={rating}
          type="button"
          className="grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] text-[var(--warning)] hover:bg-[var(--bg-hover)]"
          onClick={() => onChange?.(rating)}
          aria-label={`Set excitement ${rating}`}
        >
          <Star size={18} fill={Number(value) >= rating ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

function IdeaModal({ open, idea, onClose, onSubmit }) {
  const [form, setForm] = useState(initialForm);
  const [linkInput, setLinkInput] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(
      idea
        ? {
            title: idea.title || '',
            description: idea.description || '',
            problem_solved: idea.problem_solved || '',
            status: idea.status || 'Raw Idea',
            category: idea.category || 'App',
            excitement: idea.excitement || 3,
            reference_links: idea.reference_links || [],
            notes: idea.notes || ''
          }
        : initialForm
    );
    setLinkInput('');
  }, [open, idea]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function addLink(event) {
    event?.preventDefault();
    const link = linkInput.trim();
    if (!link) return;
    if (!isUrl(link)) {
      toast.error('Reference link must be a valid URL');
      return;
    }
    update('reference_links', [...new Set([...form.reference_links, normalizeExternalUrl(link)])]);
    setLinkInput('');
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error('Idea title is required');
      return;
    }
    try {
      await onSubmit({
        ...form,
        title: form.title.trim(),
        excitement: Number(form.excitement)
      });
      toast.success(idea ? 'Idea updated' : 'Idea captured');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title={idea ? 'Edit Idea' : 'Capture Idea'} onClose={onClose} width="max-w-3xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label>Title</label>
          <input className="input" value={form.title} onChange={(event) => update('title', event.target.value)} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Status</label>
            <select className="input" value={form.status} onChange={(event) => update('status', event.target.value)}>
              {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Category</label>
            <select className="input" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Excitement</label>
          <Stars value={form.excitement} onChange={(rating) => update('excitement', rating)} />
        </div>
        <div className="field">
          <label>Description</label>
          <textarea className="input min-h-28 py-3" value={form.description} onChange={(event) => update('description', event.target.value)} />
        </div>
        <div className="field">
          <label>Problem it solves</label>
          <textarea className="input min-h-24 py-3" value={form.problem_solved} onChange={(event) => update('problem_solved', event.target.value)} />
        </div>
        <div className="field">
          <label>Reference links</label>
          <div className="flex gap-2">
            <input
              className="input"
              value={linkInput}
              onChange={(event) => setLinkInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') addLink(event);
              }}
              placeholder="https://..."
            />
            <Button type="button" variant="secondary" icon={Plus} onClick={addLink}>Add</Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {form.reference_links.map((link) => (
              <span key={link} className="inline-flex h-8 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-muted)] px-2 text-xs font-semibold text-[var(--accent)]">
                {link}
                <button
                  type="button"
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  onClick={() => update('reference_links', form.reference_links.filter((item) => item !== link))}
                  aria-label={`Remove ${link}`}
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        </div>
        <div className="field">
          <label>Notes and thoughts</label>
          <textarea className="input min-h-24 py-3" value={form.notes} onChange={(event) => update('notes', event.target.value)} />
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">{idea ? 'Save Idea' : 'Capture Idea'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function IdeaCard({ idea, archived = false, onEdit, onArchive, onConvert }) {
  const links = (idea.reference_links || []).map(safeExternalUrl).filter(Boolean);
  const canConvert = !archived && !['Converted to Project', 'Rejected'].includes(idea.status);
  return (
    <Card className="p-5">
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">{idea.title}</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant={statusVariant(idea.status)}>{idea.status}</Badge>
              <Badge>{idea.category}</Badge>
            </div>
          </div>
          <Lightbulb size={20} className="text-[var(--accent)]" />
        </div>
        <p className="line-clamp-2 text-sm leading-6 text-[var(--text-secondary)]">{idea.description || 'No description'}</p>
        <p className="text-sm text-[var(--text-muted)]">{idea.problem_solved || 'No problem statement yet.'}</p>
        <div className="flex items-center gap-1 text-[var(--warning)]">
          {[1, 2, 3, 4, 5].map((rating) => (
            <Star key={rating} size={16} fill={Number(idea.excitement) >= rating ? 'currentColor' : 'none'} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--text-secondary)]">
          <span>{relativeDate(idea.created_at)}</span>
          {links.length ? (
            <a className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]" href={links[0]} target="_blank" rel="noreferrer">
              {links.length} links <ExternalLink size={14} />
            </a>
          ) : (
            <span>No links</span>
          )}
          {idea.project_id ? (
            <Link className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]" to={`/projects/${idea.project_id}`}>
              Project <LinkIcon size={14} />
            </Link>
          ) : null}
        </div>
        <div className="mt-auto flex flex-wrap gap-2">
          {canConvert ? <Button variant="secondary" icon={LinkIcon} onClick={() => onConvert(idea)}>Convert to Project</Button> : null}
          {!archived ? <Button variant="secondary" icon={Archive} onClick={() => onArchive(idea)}>Archive</Button> : null}
          <Button onClick={() => onEdit(idea)}>Edit</Button>
        </div>
      </div>
    </Card>
  );
}

function Chip({ active, children, onClick }) {
  return (
    <button
      className={`h-8 rounded-[var(--radius-sm)] border px-3 text-xs font-semibold transition ${
        active
          ? 'border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function Ideas() {
  const [filters, setFilters] = useState({ statuses: [], categories: [], sort: 'excitement' });
  const [modal, setModal] = useState({ open: false, idea: null });
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [convertTarget, setConvertTarget] = useState(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const query = {
    status: filters.statuses.join(','),
    category: filters.categories.join(','),
    sort: filters.sort
  };
  const ideas = useIdeas(query, { sort: 'date' });

  useEffect(() => {
    if (ideas.error) toast.error(ideas.error);
  }, [ideas.error]);

  function toggleFilter(field, value) {
    setFilters((current) => ({
      ...current,
      [field]: current[field].includes(value)
        ? current[field].filter((item) => item !== value)
        : [...current[field], value]
    }));
  }

  async function submitIdea(body) {
    if (modal.idea) await ideas.updateIdea(modal.idea.id, body);
    else await ideas.createIdea(body);
    await ideas.reload();
  }

  async function confirmArchive() {
    if (!archiveTarget) return;
    try {
      await ideas.archiveIdea(archiveTarget.id);
      toast.success('Idea archived');
      setArchiveTarget(null);
      await ideas.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function confirmConvert() {
    if (!convertTarget) return;
    try {
      const result = await ideas.convertIdea(convertTarget.id);
      toast.success(
        <span>
          Project created. <Link className="font-semibold text-[var(--accent)]" to={`/projects/${result.project.id}`}>View it</Link>
        </span>
      );
      setConvertTarget(null);
      await ideas.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <PageWrapper
      title="Ideas"
      subtitle="Capture, validate, archive, and convert promising ideas into projects."
      action={<Button icon={Plus} onClick={() => setModal({ open: true, idea: null })}>Capture Idea</Button>}
    >
      <Card className="p-4">
        <div className="grid gap-4 xl:grid-cols-[1fr_1fr_220px]">
          <div>
            <div className="mb-2 text-xs font-bold uppercase text-[var(--text-muted)]">Status</div>
            <div className="flex flex-wrap gap-2">
              {statuses.map((status) => (
                <Chip key={status} active={filters.statuses.includes(status)} onClick={() => toggleFilter('statuses', status)}>
                  {status}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs font-bold uppercase text-[var(--text-muted)]">Category</div>
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <Chip key={category} active={filters.categories.includes(category)} onClick={() => toggleFilter('categories', category)}>
                  {category}
                </Chip>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Sort</label>
            <select className="input" value={filters.sort} onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value }))}>
              <option value="excitement">Excitement</option>
              <option value="date">Date</option>
            </select>
          </div>
        </div>
      </Card>

      <section className="grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Active Ideas</h2>
          <span className="text-sm text-[var(--text-secondary)]">{ideas.ideas.length} ideas</span>
        </div>
        {ideas.ideas.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ideas.ideas.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                onEdit={(item) => setModal({ open: true, idea: item })}
                onArchive={setArchiveTarget}
                onConvert={setConvertTarget}
              />
            ))}
          </div>
        ) : (
          <Card className="p-8 text-center text-sm text-[var(--text-secondary)]">No active ideas match the current filters.</Card>
        )}
      </section>

      <section className="grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <button className="text-left font-semibold text-[var(--text-primary)]" onClick={() => setArchivedOpen((current) => !current)}>
            Archived
          </button>
          <span className="text-sm text-[var(--text-secondary)]">{ideas.archivedIdeas.length} ideas</span>
        </div>
        {archivedOpen ? (
          ideas.archivedIdeas.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {ideas.archivedIdeas.map((idea) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  archived
                  onEdit={(item) => setModal({ open: true, idea: item })}
                  onArchive={setArchiveTarget}
                  onConvert={setConvertTarget}
                />
              ))}
            </div>
          ) : (
            <Card className="p-8 text-center text-sm text-[var(--text-secondary)]">No archived ideas yet.</Card>
          )
        ) : null}
      </section>

      <IdeaModal
        open={modal.open}
        idea={modal.idea}
        onClose={() => setModal({ open: false, idea: null })}
        onSubmit={submitIdea}
      />
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Idea"
        message="This idea will be archived and hidden from the active ideas section."
        confirmLabel="Archive"
        onConfirm={confirmArchive}
        onCancel={() => setArchiveTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(convertTarget)}
        title="Convert Idea"
        message="Create a new project from this idea and mark the idea as converted?"
        confirmLabel="Create Project"
        onConfirm={confirmConvert}
        onCancel={() => setConvertTarget(null)}
      />
    </PageWrapper>
  );
}
