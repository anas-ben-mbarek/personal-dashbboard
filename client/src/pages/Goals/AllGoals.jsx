import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { format, parseISO } from 'date-fns';
import { Check, ChevronDown, ChevronUp, Plus, RotateCcw, Trash2, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { api } from '../../lib/api';
import { useGoals } from '../../hooks/useGoals';

const categories = ['Career', 'Financial', 'Learning', 'Health', 'Personal', 'Business'];
const statuses = ['Active', 'Achieved', 'Dropped'];

const emptyForm = {
  title: '',
  description: '',
  why: '',
  category: 'Personal',
  target_date: '',
  project_ids: [],
  learning_topic_ids: [],
  milestones: [{ title: '', month: '' }]
};

function todayMonth() {
  return new Date().toISOString().slice(0, 7);
}

function monthLabel(month) {
  if (!month) return 'Unscheduled';
  return format(parseISO(`${month}-01`), 'MMMM yyyy');
}

function daysRemaining(date) {
  if (!date) return 'No target date';
  const today = new Date();
  const target = new Date(`${date}T00:00:00`);
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((target - today) / 86400000);
  if (days < 0) return `${Math.abs(days)} days overdue`;
  if (days === 0) return 'Due today';
  return `${days} days left`;
}

function statusVariant(status) {
  if (status === 'Achieved') return 'positive';
  if (status === 'Dropped') return 'negative';
  return 'accent';
}

function groupMilestones(milestones) {
  return milestones.reduce((groups, milestone) => {
    const key = milestone.month || 'Unscheduled';
    if (!groups[key]) groups[key] = [];
    groups[key].push(milestone);
    return groups;
  }, {});
}

function GoalSkeleton() {
  return (
    <PageWrapper title="All Goals" subtitle="Loading goals.">
      <Card className="p-5"><div className="skeleton h-24 rounded-[var(--radius-sm)]" /></Card>
      <Card className="p-5"><div className="skeleton h-80 rounded-[var(--radius-sm)]" /></Card>
    </PageWrapper>
  );
}

function MultiSelect({ label, value, options, onChange }) {
  return (
    <div className="field">
      <label>{label}</label>
      <select
        className="input min-h-32 py-2"
        multiple
        value={value.map(String)}
        onChange={(event) =>
          onChange(Array.from(event.target.selectedOptions).map((option) => Number(option.value)))
        }
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>{option.name}</option>
        ))}
      </select>
    </div>
  );
}

function NewGoalModal({ open, onClose, onSubmit, projects, topics }) {
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    if (open) setForm(emptyForm);
  }, [open]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateMilestone(index, field, value) {
    setForm((current) => ({
      ...current,
      milestones: current.milestones.map((milestone, itemIndex) =>
        itemIndex === index ? { ...milestone, [field]: value } : milestone
      )
    }));
  }

  function removeMilestone(index) {
    setForm((current) => ({
      ...current,
      milestones: current.milestones.filter((_, itemIndex) => itemIndex !== index)
    }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error('Goal title is required');
      return;
    }
    const milestones = form.milestones
      .map((milestone) => ({ title: milestone.title.trim(), month: milestone.month || null }))
      .filter((milestone) => milestone.title);
    try {
      await onSubmit({
        ...form,
        title: form.title.trim(),
        description: form.description.trim() || null,
        why: form.why.trim() || null,
        target_date: form.target_date || null,
        milestones
      });
      toast.success('Goal created');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="New Goal" onClose={onClose} width="max-w-4xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Title</label>
            <input className="input" value={form.title} onChange={(event) => update('title', event.target.value)} />
          </div>
          <div className="field">
            <label>Category</label>
            <select className="input" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Target date</label>
            <input className="input" type="date" value={form.target_date} onChange={(event) => update('target_date', event.target.value)} />
          </div>
          <div className="field">
            <label>Description</label>
            <input className="input" value={form.description} onChange={(event) => update('description', event.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Why this matters</label>
          <textarea className="input min-h-24 py-3" value={form.why} onChange={(event) => update('why', event.target.value)} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <MultiSelect label="Link to projects" value={form.project_ids} options={projects} onChange={(value) => update('project_ids', value)} />
          <MultiSelect label="Link to learning topics" value={form.learning_topic_ids} options={topics} onChange={(value) => update('learning_topic_ids', value)} />
        </div>
        <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="font-semibold">Milestones</h3>
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => update('milestones', [...form.milestones, { title: '', month: '' }])}
            >
              Add Row
            </Button>
          </div>
          <div className="grid gap-3">
            {form.milestones.map((milestone, index) => (
              <div key={index} className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
                <input
                  className="input"
                  value={milestone.title}
                  onChange={(event) => updateMilestone(index, 'title', event.target.value)}
                  placeholder="Milestone title"
                />
                <input
                  className="input"
                  type="month"
                  value={milestone.month}
                  onChange={(event) => updateMilestone(index, 'month', event.target.value)}
                />
                <Button variant="ghost" icon={Trash2} onClick={() => removeMilestone(index)} />
              </div>
            ))}
            {!form.milestones.length ? <div className="text-sm text-[var(--text-secondary)]">No milestones added.</div> : null}
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Create Goal</Button>
        </div>
      </form>
    </Modal>
  );
}

function CheckinModal({ goal, open, onClose, onSubmit }) {
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) setNote('');
  }, [open]);

  async function submit(event) {
    event.preventDefault();
    if (!note.trim()) {
      toast.error('Check-in note is required');
      return;
    }
    try {
      await onSubmit(goal.id, { month: todayMonth(), note: note.trim() });
      toast.success('Check-in saved');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title={`Monthly Check-in: ${goal?.title || ''}`} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label>{monthLabel(todayMonth())}</label>
          <textarea className="input min-h-36 py-3" value={note} onChange={(event) => setNote(event.target.value)} />
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save Check-in</Button>
        </div>
      </form>
    </Modal>
  );
}

function ManualProgress({ goal, onSave }) {
  const [value, setValue] = useState(goal.progress);

  useEffect(() => {
    setValue(goal.progress);
  }, [goal.progress]);

  async function save() {
    if (Number(value) === Number(goal.progress)) return;
    try {
      await onSave(goal.id, { progress: Number(value) });
    } catch (error) {
      toast.error(error.message);
      setValue(goal.progress);
    }
  }

  return (
    <div className="field">
      <label>Manual progress</label>
      <input
        type="range"
        min="0"
        max="100"
        value={value}
        onBlur={save}
        onMouseUp={save}
        onChange={(event) => setValue(event.target.value)}
      />
      <div className="mono-number text-sm text-[var(--text-secondary)]">{value}%</div>
    </div>
  );
}

function GoalCard({ goal, expanded, onExpand, onMilestoneToggle, onUpdateGoal, onStatusAction, onCheckin }) {
  const grouped = groupMilestones(goal.milestones || []);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{goal.title}</h2>
            <Badge variant="accent">{goal.category}</Badge>
            <Badge variant={statusVariant(goal.status)}>{goal.status}</Badge>
          </div>
          {goal.why ? <p className="mt-3 text-sm italic leading-6 text-[var(--text-secondary)]">{goal.why}</p> : null}
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--text-secondary)]">{daysRemaining(goal.target_date)}</span>
              <span className="mono-number text-sm text-[var(--text-secondary)]">{goal.progress}%</span>
            </div>
            <ProgressBar value={goal.progress} state={goal.progress >= 100 ? 'positive' : 'neutral'} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {(goal.projects || []).map((project) => (
              <Link key={project.id} to={`/projects/${project.id}`}><Badge variant="accent">{project.name}</Badge></Link>
            ))}
            {(goal.learning || []).map((topic) => (
              <Link key={topic.id} to="/learning"><Badge>{topic.name}</Badge></Link>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={expanded ? ChevronUp : ChevronDown} onClick={() => onExpand(goal.id)}>
            {expanded ? 'Collapse' : 'Expand'}
          </Button>
          <Button variant="secondary" onClick={() => onCheckin(goal)}>Monthly Check-in</Button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-5 grid gap-5 border-t border-[var(--border)] pt-5">
          {goal.milestones?.length ? (
            <div className="grid gap-4">
              {Object.entries(grouped).map(([month, milestones]) => (
                <div key={month}>
                  <div className="mb-2 text-sm font-semibold text-[var(--text-secondary)]">{monthLabel(month === 'Unscheduled' ? null : month)}</div>
                  <div className="grid gap-2">
                    {milestones.map((milestone) => (
                      <button
                        key={milestone.id}
                        className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-left transition hover:bg-[var(--bg-hover)]"
                        onClick={() => onMilestoneToggle(milestone)}
                      >
                        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-sm)] border ${
                          milestone.status === 'done'
                            ? 'border-[var(--positive-border)] bg-[var(--positive-muted)] text-[var(--positive)]'
                            : 'border-[var(--border-strong)] text-[var(--text-muted)]'
                        }`}>
                          {milestone.status === 'done' ? <Check size={15} /> : null}
                        </span>
                        <span className={milestone.status === 'done' ? 'line-through text-[var(--text-muted)]' : ''}>{milestone.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ManualProgress goal={goal} onSave={onUpdateGoal} />
          )}

          <div>
            <div className="mb-2 text-sm font-semibold text-[var(--text-secondary)]">Monthly Check-ins</div>
            <div className="grid gap-2">
              {(goal.checkins || []).map((checkin) => (
                <div key={checkin.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                  <div className="text-sm font-semibold">{monthLabel(checkin.month)}</div>
                  <div className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">{checkin.note}</div>
                </div>
              ))}
              {!goal.checkins?.length ? <div className="text-sm text-[var(--text-secondary)]">No check-ins yet.</div> : null}
            </div>
          </div>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-[var(--border)] pt-4">
        {goal.status === 'Active' ? (
          <>
            <Button variant="secondary" icon={Trophy} onClick={() => onStatusAction('achieve', goal)}>Achieve</Button>
            <Button variant="danger" onClick={() => onStatusAction('drop', goal)}>Drop</Button>
          </>
        ) : (
          <Button variant="secondary" icon={RotateCcw} onClick={() => onUpdateGoal(goal.id, { status: 'Active' })}>Reactivate</Button>
        )}
      </div>
    </Card>
  );
}

export default function AllGoals() {
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [checkinGoal, setCheckinGoal] = useState(null);
  const [projects, setProjects] = useState([]);
  const [topics, setTopics] = useState([]);
  const filters = useMemo(() => ({ status, category }), [status, category]);
  const {
    goals,
    loading,
    error,
    createGoal,
    updateGoal,
    dropGoal,
    updateMilestone,
    addCheckin
  } = useGoals(filters);

  useEffect(() => {
    Promise.all([api.projects.list({ sort: 'created' }), api.learning.list()])
      .then(([projectRows, topicRows]) => {
        setProjects(projectRows);
        setTopics(topicRows);
      })
      .catch((loadError) => toast.error(loadError.message));
  }, []);

  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  if (loading && !goals.length) return <GoalSkeleton />;

  async function toggleMilestone(milestone) {
    try {
      await updateMilestone(milestone.id, {
        status: milestone.status === 'done' ? 'pending' : 'done'
      });
    } catch (toggleError) {
      toast.error(toggleError.message);
    }
  }

  async function confirmStatusAction() {
    if (!confirm) return;
    try {
      if (confirm.type === 'achieve') {
        await updateGoal(confirm.goal.id, { status: 'Achieved' });
        toast.success('Goal achieved');
      } else {
        await dropGoal(confirm.goal.id);
        toast.success('Goal dropped');
      }
      setConfirm(null);
    } catch (actionError) {
      toast.error(actionError.message);
    }
  }

  return (
    <PageWrapper
      title="All Goals"
      subtitle="Create, filter, link, check in, and update goal progress."
      action={<Button icon={Plus} onClick={() => setModalOpen(true)}>New Goal</Button>}
    >
      <Card className="p-4">
        <div className="toolbar">
          <div className="flex flex-wrap gap-3">
            <select className="input w-44" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">All statuses</option>
              {statuses.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select className="input w-44" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <Link className="text-sm font-semibold text-[var(--accent)]" to="/goals">Dashboard</Link>
        </div>
      </Card>

      <div className="grid gap-4">
        {goals.map((goal) => (
          <GoalCard
            key={goal.id}
            goal={goal}
            expanded={expanded === goal.id}
            onExpand={(id) => setExpanded(expanded === id ? null : id)}
            onMilestoneToggle={toggleMilestone}
            onUpdateGoal={updateGoal}
            onStatusAction={(type, item) => setConfirm({ type, goal: item })}
            onCheckin={(item) => setCheckinGoal(item)}
          />
        ))}
        {!goals.length ? (
          <Card className="p-5">
            <div className="text-sm text-[var(--text-secondary)]">No goals match these filters.</div>
          </Card>
        ) : null}
      </div>

      <NewGoalModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={createGoal}
        projects={projects}
        topics={topics}
      />
      <CheckinModal
        goal={checkinGoal}
        open={Boolean(checkinGoal)}
        onClose={() => setCheckinGoal(null)}
        onSubmit={addCheckin}
      />
      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.type === 'achieve' ? 'Mark Goal Achieved' : 'Drop Goal'}
        message={
          confirm?.type === 'achieve'
            ? 'This will mark the goal as achieved, set progress to 100%, and record today as the achieved date.'
            : 'This will move the goal to Dropped. It remains available through the status filter.'
        }
        confirmLabel={confirm?.type === 'achieve' ? 'Achieve' : 'Drop'}
        onConfirm={confirmStatusAction}
        onCancel={() => setConfirm(null)}
      />
    </PageWrapper>
  );
}
