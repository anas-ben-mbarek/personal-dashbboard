import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Brain, Link as LinkIcon, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { BarChart } from '../../components/charts/BarChart';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { displayDate, todayIso } from '../../lib/formatters';
import { api } from '../../lib/api';
import { useProjects } from '../../hooks/useProjects';
import { useSkills } from '../../hooks/useSkills';

const categories = ['Frontend', 'Backend', 'DevOps', 'Design', 'Mobile', 'Soft Skills', 'Languages', 'Tools', 'Other'];
const levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
const levelRank = { Expert: 4, Advanced: 3, Intermediate: 2, Beginner: 1 };

const initialForm = {
  name: '',
  category: 'Frontend',
  level: 'Beginner',
  acquired_date: todayIso(),
  last_used_date: '',
  source_topic_id: '',
  projectIds: []
};

function levelVariant(level) {
  if (level === 'Expert') return 'warning';
  if (level === 'Advanced') return 'positive';
  if (level === 'Intermediate') return 'accent';
  return 'neutral';
}

function toggleValue(values, value) {
  return values.includes(value) ? values.filter((item) => item !== value) : [...values, value];
}

function AddSkillModal({ open, onClose, onSubmit }) {
  const [form, setForm] = useState(initialForm);
  const [topics, setTopics] = useState([]);

  useEffect(() => {
    if (!open) return;
    setForm({ ...initialForm, acquired_date: todayIso() });
    api.learning.list().then(setTopics).catch((error) => toast.error(error.message));
  }, [open]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Skill name is required');
      return;
    }
    try {
      await onSubmit({
        name: form.name.trim(),
        category: form.category,
        level: form.level,
        acquired_date: form.acquired_date || todayIso(),
        source_topic_id: form.source_topic_id || null
      });
      toast.success('Skill added');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="Add Skill" onClose={onClose} width="max-w-2xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label>Skill name</label>
          <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="field">
            <label>Category</label>
            <select className="input" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Level</label>
            <select className="input" value={form.level} onChange={(event) => update('level', event.target.value)}>
              {levels.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Acquired date</label>
            <input className="input" type="date" value={form.acquired_date} onChange={(event) => update('acquired_date', event.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Source topic</label>
          <select className="input" value={form.source_topic_id} onChange={(event) => update('source_topic_id', event.target.value)}>
            <option value="">No source topic</option>
            {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
          </select>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Add Skill</Button>
        </div>
      </form>
    </Modal>
  );
}

function EditSkillModal({ open, skill, projects, onClose, onSubmit }) {
  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    if (!skill) return;
    setForm({
      name: skill.name || '',
      category: skill.category || 'Other',
      level: skill.level || 'Beginner',
      acquired_date: skill.acquired_date || '',
      last_used_date: skill.last_used_date || '',
      source_topic_id: skill.source_topic_id || '',
      projectIds: (skill.projects || []).map((project) => Number(project.id))
    });
  }, [skill]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast.error('Skill name is required');
      return;
    }
    try {
      await onSubmit(skill, {
        name: form.name.trim(),
        category: form.category,
        level: form.level,
        acquired_date: form.acquired_date || null,
        last_used_date: form.last_used_date || null,
        source_topic_id: form.source_topic_id || null,
        projectIds: form.projectIds
      });
      toast.success('Skill updated');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="Edit Skill" onClose={onClose} width="max-w-2xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label>Skill name</label>
          <input className="input" value={form.name} onChange={(event) => update('name', event.target.value)} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Category</label>
            <select className="input" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Level</label>
            <select className="input" value={form.level} onChange={(event) => update('level', event.target.value)}>
              {levels.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Acquired date</label>
            <input className="input" type="date" value={form.acquired_date} onChange={(event) => update('acquired_date', event.target.value)} />
          </div>
          <div className="field">
            <label>Last used date</label>
            <input className="input" type="date" value={form.last_used_date} onChange={(event) => update('last_used_date', event.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Linked projects</label>
          <select
            className="input min-h-36 py-2"
            multiple
            value={form.projectIds.map(String)}
            onChange={(event) => {
              const selected = Array.from(event.target.selectedOptions).map((option) => Number(option.value));
              update('projectIds', selected);
            }}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save Skill</Button>
        </div>
      </form>
    </Modal>
  );
}

function SkillCard({ skill, onEdit, onDelete }) {
  return (
    <Card interactive className="p-5">
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">{skill.name}</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge>{skill.category}</Badge>
              <Badge variant={levelVariant(skill.level)}>{skill.level}</Badge>
              {skill.review_needed ? <Badge variant="warning">Review</Badge> : null}
            </div>
          </div>
          <Brain size={20} className="text-[var(--accent)]" />
        </div>
        <div className="grid gap-1 text-sm text-[var(--text-secondary)]">
          <div>Acquired: {displayDate(skill.acquired_date)}</div>
          <div>{skill.last_used_date ? `Last used: ${displayDate(skill.last_used_date)}` : 'Never used in projects'}</div>
          <div>{skill.linked_projects_count || 0} project links</div>
        </div>
        {skill.source_topic_name ? (
          <Link className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)]" to="/learning">
            <LinkIcon size={15} /> {skill.source_topic_name}
          </Link>
        ) : null}
        <div className="mt-auto flex justify-between gap-2">
          <Button variant="secondary" onClick={() => onEdit(skill)}>Edit</Button>
          <Button variant="ghost" icon={Trash2} onClick={() => onDelete(skill)} />
        </div>
      </div>
    </Card>
  );
}

export default function Skills() {
  const [filters, setFilters] = useState({ levels: [], categories: [], reviewNeeded: false });
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const query = {
    level: filters.levels.join(','),
    category: filters.categories.join(','),
    review_needed: filters.reviewNeeded ? '1' : ''
  };
  const skills = useSkills(query);
  const projects = useProjects({ sort: 'created' });

  useEffect(() => {
    if (skills.error) toast.error(skills.error);
  }, [skills.error]);

  const grouped = useMemo(() => {
    return categories.map((category) => ({
      category,
      skills: skills.skills
        .filter((skill) => skill.category === category)
        .sort((a, b) => levelRank[b.level] - levelRank[a.level] || a.name.localeCompare(b.name))
    }));
  }, [skills.skills]);

  const activeCategories = grouped.filter((group) => group.skills.length).length;

  async function createSkill(body) {
    await skills.createSkill(body);
    await skills.reload();
  }

  async function updateSkill(skill, body) {
    const currentProjectIds = new Set((skill.projects || []).map((project) => Number(project.id)));
    const nextProjectIds = new Set(body.projectIds.map(Number));
    await skills.updateSkill(skill.id, {
      name: body.name,
      category: body.category,
      level: body.level,
      acquired_date: body.acquired_date,
      last_used_date: body.last_used_date,
      source_topic_id: body.source_topic_id
    });
    for (const projectId of nextProjectIds) {
      if (!currentProjectIds.has(projectId)) await skills.linkProject(skill.id, { project_id: projectId });
    }
    for (const projectId of currentProjectIds) {
      if (!nextProjectIds.has(projectId)) await skills.unlinkProject(skill.id, projectId);
    }
    await skills.reload();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await skills.deleteSkill(deleteTarget.id);
      toast.success('Skill deleted');
      setDeleteTarget(null);
      await skills.reload();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <PageWrapper
      title={`${skills.skills.length} skills across ${activeCategories} categories`}
      subtitle="Skill inventory with source topics, project usage, and review cues."
      action={<Button icon={Plus} onClick={() => setAddOpen(true)}>Add Skill</Button>}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <Card className="p-5">
          <div className="mb-3 font-semibold">Level Distribution</div>
          {skills.stats.byLevel.length ? (
            <BarChart data={skills.stats.byLevel} valueFormatter={(value) => `${value} skills`} labelKey="name" />
          ) : (
            <div className="text-sm text-[var(--text-secondary)]">No skills recorded yet.</div>
          )}
        </Card>
        <div className="grid gap-5">
          <Card className="p-5">
            <h2 className="font-semibold">Recently Acquired</h2>
            <div className="mt-4 grid gap-3">
              {skills.stats.recentlyAcquired.map((skill) => (
                <div key={skill.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                  <span className="font-semibold">{skill.name}</span>
                  <Badge variant={levelVariant(skill.level)}>{skill.level}</Badge>
                </div>
              ))}
              {!skills.stats.recentlyAcquired.length ? <div className="text-sm text-[var(--text-secondary)]">No recent skills.</div> : null}
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold">Used In Active Projects</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {skills.stats.usedInActiveProjects.map((skill) => (
                <Badge key={`${skill.id}-${skill.project_id}`} variant="positive">{skill.name} | {skill.project_name}</Badge>
              ))}
              {!skills.stats.usedInActiveProjects.length ? <div className="text-sm text-[var(--text-secondary)]">No skills are linked to active projects.</div> : null}
            </div>
          </Card>
        </div>
      </div>

      <Card className="p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
          <SlidersHorizontal size={16} />
          Filters
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div>
            <div className="mb-2 text-xs font-bold uppercase text-[var(--text-muted)]">Level</div>
            <div className="flex flex-wrap gap-2">
              {levels.map((level) => (
                <button
                  key={level}
                  className={`h-8 rounded-[var(--radius-sm)] border px-3 text-xs font-semibold transition ${
                    filters.levels.includes(level)
                      ? 'border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                  onClick={() => setFilters((current) => ({ ...current, levels: toggleValue(current.levels, level) }))}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs font-bold uppercase text-[var(--text-muted)]">Category</div>
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <button
                  key={category}
                  className={`h-8 rounded-[var(--radius-sm)] border px-3 text-xs font-semibold transition ${
                    filters.categories.includes(category)
                      ? 'border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                  onClick={() => setFilters((current) => ({ ...current, categories: toggleValue(current.categories, category) }))}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-end gap-3">
            <label className="flex min-h-10 items-center gap-3 text-sm font-semibold text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={filters.reviewNeeded}
                onChange={(event) => setFilters((current) => ({ ...current, reviewNeeded: event.target.checked }))}
              />
              Review needed
            </label>
            <Button variant="secondary" onClick={() => setFilters({ levels: [], categories: [], reviewNeeded: false })}>Clear</Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-6">
        {grouped.map((group) => (
          <section key={group.category} className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold">{group.category}</h2>
              <span className="text-sm text-[var(--text-secondary)]">{group.skills.length} skills</span>
            </div>
            {group.skills.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {group.skills.map((skill) => (
                  <SkillCard key={skill.id} skill={skill} onEdit={setEditing} onDelete={setDeleteTarget} />
                ))}
              </div>
            ) : (
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-secondary)]">
                No skills in this category.
              </div>
            )}
          </section>
        ))}
      </div>

      <AddSkillModal open={addOpen} onClose={() => setAddOpen(false)} onSubmit={createSkill} />
      <EditSkillModal
        open={Boolean(editing)}
        skill={editing}
        projects={projects}
        onClose={() => setEditing(null)}
        onSubmit={updateSkill}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Skill"
        message="This skill will be removed from your profile and unlinked from projects."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageWrapper>
  );
}
