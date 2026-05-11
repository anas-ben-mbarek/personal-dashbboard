import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { MiniBarChart } from '../../components/charts/MiniBarChart';
import { displayDate, todayIso } from '../../lib/formatters';
import { useProjects } from '../../hooks/useProjects';
import { useTodoStore } from '../../store/useTodoStore';

const categoryOptions = ['Work', 'Personal', 'Errands', 'Learning'];
const priorityOptions = ['Normal', 'Urgent'];

const initialForm = {
  title: '',
  priority: 'Normal',
  category: 'Work',
  time_estimate: '',
  project_id: '',
  date: todayIso(),
  repeat_daily: false
};

function addDays(date, amount) {
  const next = new Date(`${date}T00:00:00`);
  next.setDate(next.getDate() + amount);
  return next.toISOString().slice(0, 10);
}

function priorityVariant(priority) {
  return priority === 'Urgent' ? 'warning' : 'neutral';
}

function categoryVariant(category) {
  if (category === 'Learning') return 'accent';
  if (category === 'Personal') return 'positive';
  if (category === 'Errands') return 'warning';
  return 'neutral';
}

function AddTodoModal({ open, onClose, onSubmit, projects, defaultDate }) {
  const [form, setForm] = useState({ ...initialForm, date: defaultDate });

  useEffect(() => {
    if (open) setForm({ ...initialForm, date: defaultDate });
  }, [open, defaultDate]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error('Task title is required');
      return;
    }
    if (form.time_estimate && Number(form.time_estimate) <= 0) {
      toast.error('Time estimate must be greater than zero');
      return;
    }

    try {
      await onSubmit({
        ...form,
        title: form.title.trim(),
        time_estimate: form.time_estimate ? Number(form.time_estimate) : null,
        project_id: form.project_id ? Number(form.project_id) : null
      });
      toast.success(form.repeat_daily ? 'Recurring task created' : 'Task added');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="Add Task" onClose={onClose} width="max-w-2xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label>Title</label>
          <input className="input" value={form.title} onChange={(event) => update('title', event.target.value)} />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Priority</label>
            <select className="input" value={form.priority} onChange={(event) => update('priority', event.target.value)}>
              {priorityOptions.map((priority) => (
                <option key={priority} value={priority}>{priority}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Category</label>
            <select className="input" value={form.category} onChange={(event) => update('category', event.target.value)}>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Time estimate</label>
            <input className="input" type="number" min="1" value={form.time_estimate} onChange={(event) => update('time_estimate', event.target.value)} />
          </div>
          <div className="field">
            <label>Date</label>
            <input className="input" type="date" value={form.date} onChange={(event) => update('date', event.target.value)} />
          </div>
          <div className="field md:col-span-2">
            <label>Project</label>
            <select className="input" value={form.project_id} onChange={(event) => update('project_id', event.target.value)}>
              <option value="">No project</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
          </div>
        </div>
        <label className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <input type="checkbox" checked={form.repeat_daily} onChange={(event) => update('repeat_daily', event.target.checked)} />
          Repeat daily
        </label>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Add Task</Button>
        </div>
      </form>
    </Modal>
  );
}

function TodoRow({ todo, readOnly, onToggle, onCarry, onDelete }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 ${todo.completed ? 'opacity-70' : ''}`}>
      <button
        className={`grid h-8 w-8 place-items-center rounded-[var(--radius-sm)] border ${
          todo.completed
            ? 'border-[var(--positive-border)] bg-[var(--positive-muted)] text-[var(--positive)]'
            : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
        }`}
        disabled={readOnly}
        onClick={() => onToggle(todo)}
        aria-label={todo.completed ? 'Mark incomplete' : 'Mark complete'}
      >
        {todo.completed ? <Check size={17} /> : null}
      </button>
      <div className="min-w-0 flex-1">
        <div className={`font-semibold ${todo.completed ? 'line-through text-[var(--text-muted)]' : ''}`}>{todo.title}</div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge variant={priorityVariant(todo.priority)}>{todo.priority}</Badge>
          <Badge variant={categoryVariant(todo.category)}>{todo.category}</Badge>
          {todo.time_estimate ? <Badge>{todo.time_estimate} min</Badge> : null}
          {todo.project_name ? <Badge variant="accent">{todo.project_name}</Badge> : null}
          {todo.carried_over ? <Badge variant="warning">Carried over</Badge> : null}
        </div>
      </div>
      {!readOnly && !todo.completed ? (
        <Button variant="ghost" icon={ArrowRight} onClick={() => onCarry(todo)}>Tomorrow</Button>
      ) : null}
      {!readOnly ? <Button variant="ghost" icon={Trash2} onClick={() => onDelete(todo)} /> : null}
    </div>
  );
}

function TodoSection({ title, todos, readOnly, onToggle, onCarry, onDelete }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-sm text-[var(--text-secondary)]">{todos.length} tasks</span>
      </div>
      <div className="grid gap-3">
        {todos.map((todo) => (
          <TodoRow key={todo.id} todo={todo} readOnly={readOnly} onToggle={onToggle} onCarry={onCarry} onDelete={onDelete} />
        ))}
        {!todos.length ? <div className="text-sm text-[var(--text-secondary)]">No tasks in this section.</div> : null}
      </div>
    </Card>
  );
}

export default function Todos() {
  const projects = useProjects({ sort: 'created' });
  const todos = useTodoStore((state) => state.todos);
  const recurring = useTodoStore((state) => state.recurring);
  const stats = useTodoStore((state) => state.stats);
  const spawnRecurring = useTodoStore((state) => state.spawnRecurring);
  const loadTodos = useTodoStore((state) => state.loadTodos);
  const createTodo = useTodoStore((state) => state.createTodo);
  const updateTodo = useTodoStore((state) => state.updateTodo);
  const deleteTodo = useTodoStore((state) => state.deleteTodo);
  const carryToTomorrow = useTodoStore((state) => state.carryToTomorrow);
  const loadRecurring = useTodoStore((state) => state.loadRecurring);
  const updateRecurring = useTodoStore((state) => state.updateRecurring);
  const deleteRecurring = useTodoStore((state) => state.deleteRecurring);
  const loadStats = useTodoStore((state) => state.loadStats);
  const [view, setView] = useState('today');
  const [historyDate, setHistoryDate] = useState(addDays(todayIso(), -1));
  const [quickTitle, setQuickTitle] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const activeDate = view === 'today' ? todayIso() : historyDate;
  const readOnly = view === 'history';

  useEffect(() => {
    async function boot() {
      try {
        await spawnRecurring();
        await Promise.all([loadTodos(activeDate), loadRecurring(), loadStats()]);
      } catch (error) {
        toast.error(error.message);
      }
    }
    boot();
  }, [spawnRecurring, loadTodos, loadRecurring, loadStats, activeDate]);

  const completed = todos.filter((todo) => todo.completed).length;
  const urgentTodos = useMemo(() => todos.filter((todo) => todo.priority === 'Urgent'), [todos]);
  const normalTodos = useMemo(() => todos.filter((todo) => todo.priority !== 'Urgent'), [todos]);
  const completionRate = todos.length ? Math.round((completed / todos.length) * 100) : 0;

  async function quickAdd(event) {
    event.preventDefault();
    if (!quickTitle.trim()) {
      toast.error('Task title is required');
      return;
    }
    try {
      await createTodo({
        title: quickTitle.trim(),
        priority: 'Normal',
        category: 'Work',
        date: todayIso()
      });
      setQuickTitle('');
      toast.success('Task added');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function toggleTodo(todo) {
    try {
      await updateTodo(todo.id, { completed: todo.completed ? 0 : 1 });
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function carry(todo) {
    try {
      await carryToTomorrow(todo.id);
      toast.success('Task carried to tomorrow');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'recurring') {
        await deleteRecurring(deleteTarget.item.id);
        toast.success('Recurring task deleted');
      } else {
        await deleteTodo(deleteTarget.item.id);
        toast.success('Task deleted');
      }
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function toggleRecurring(template) {
    try {
      await updateRecurring(template.id, { is_active: template.is_active ? 0 : 1 });
      toast.success(template.is_active ? 'Recurring task paused' : 'Recurring task resumed');
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <PageWrapper
      title="Todos"
      subtitle={view === 'today' ? `${completed} / ${todos.length} completed` : `${completed}/${todos.length} done (${completionRate}%)`}
      action={<Button icon={Plus} onClick={() => setModalOpen(true)}>Add Task</Button>}
    >
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1">
            <button
              className={`h-9 rounded-[var(--radius-sm)] px-4 text-sm font-semibold ${view === 'today' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'}`}
              onClick={() => setView('today')}
            >
              Today
            </button>
            <button
              className={`h-9 rounded-[var(--radius-sm)] px-4 text-sm font-semibold ${view === 'history' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'}`}
              onClick={() => setView('history')}
            >
              History
            </button>
          </div>
          {view === 'today' ? (
            <form className="flex min-w-[280px] flex-1 gap-2 md:max-w-xl" onSubmit={quickAdd}>
              <input className="input" value={quickTitle} onChange={(event) => setQuickTitle(event.target.value)} placeholder="Quick add task" />
              <Button type="submit" icon={Plus}>Add</Button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="secondary" icon={ChevronLeft} onClick={() => setHistoryDate(addDays(historyDate, -1))} />
              <input className="input w-44" type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} />
              <Button variant="secondary" icon={ChevronRight} onClick={() => setHistoryDate(addDays(historyDate, 1))} />
            </div>
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-4">
        <Card className="p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Completion</div>
          <div className="mt-3 text-2xl font-semibold">{completed} / {todos.length}</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">{completionRate}% done</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">This Month</div>
          <div className="mt-3 text-2xl font-semibold">{stats.thisMonth.rate}%</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">{stats.thisMonth.completed} of {stats.thisMonth.total}</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Average</div>
          <div className="mt-3 text-2xl font-semibold">{stats.avgCompletion}%</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">Daily completion</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Streak</div>
          <div className="mt-3 text-2xl font-semibold">{stats.streak} days</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">{stats.bestDayOfWeek || 'No best day yet'}</div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">This Week</h2>
          <span className="text-sm text-[var(--text-secondary)]">Completion rate</span>
        </div>
        <div className="mt-3">
          <MiniBarChart data={stats.thisWeek} />
        </div>
      </Card>

      <TodoSection title="Urgent" todos={urgentTodos} readOnly={readOnly} onToggle={toggleTodo} onCarry={carry} onDelete={(todo) => setDeleteTarget({ kind: 'todo', item: todo })} />
      <TodoSection title="Normal" todos={normalTodos} readOnly={readOnly} onToggle={toggleTodo} onCarry={carry} onDelete={(todo) => setDeleteTarget({ kind: 'todo', item: todo })} />

      {view === 'today' ? (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-semibold">Recurring</h2>
            <span className="text-sm text-[var(--text-secondary)]">{recurring.length} templates</span>
          </div>
          <div className="grid gap-3">
            {recurring.map((template) => (
              <div key={template.id} className="flex flex-wrap items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{template.title}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant={priorityVariant(template.priority)}>{template.priority}</Badge>
                    <Badge variant={categoryVariant(template.category)}>{template.category}</Badge>
                    {template.time_estimate ? <Badge>{template.time_estimate} min</Badge> : null}
                    <Badge variant={template.is_active ? 'positive' : 'neutral'}>{template.is_active ? 'Active' : 'Paused'}</Badge>
                  </div>
                </div>
                <Button variant="ghost" icon={template.is_active ? Pause : Play} onClick={() => toggleRecurring(template)}>
                  {template.is_active ? 'Pause' : 'Resume'}
                </Button>
                <Button variant="ghost" icon={Trash2} onClick={() => setDeleteTarget({ kind: 'recurring', item: template })} />
              </div>
            ))}
            {!recurring.length ? <div className="text-sm text-[var(--text-secondary)]">No recurring tasks yet.</div> : null}
          </div>
        </Card>
      ) : (
        <Card className="p-5">
          <div className="text-sm text-[var(--text-secondary)]">History for {displayDate(activeDate)} is read-only.</div>
        </Card>
      )}

      <AddTodoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={createTodo}
        projects={projects}
        defaultDate={todayIso()}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'recurring' ? 'Delete Recurring Task' : 'Delete Task'}
        message={
          deleteTarget?.kind === 'recurring'
            ? 'This recurring template will be soft deleted. Existing daily task history will remain unchanged.'
            : 'This task will be soft deleted and removed from the visible daily list.'
        }
        confirmLabel="Delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageWrapper>
  );
}
