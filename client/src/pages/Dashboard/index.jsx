import { useEffect, useMemo, useState } from 'react';
import CountUp from 'react-countup';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import {
  Activity,
  ArrowRight,
  BotMessageSquare,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CircleCheckBig,
  FileText,
  Flame,
  Folder,
  Home,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Timer,
  TrendingUp,
  WalletCards,
  X
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ChatPanel } from '../../components/chat/ChatPanel';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { MiniBarChart } from '../../components/charts/MiniBarChart';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { currency } from '../../lib/formatters';
import { useDashboard } from '../../hooks/useDashboard';
import { usePomodoroStore } from '../../store/usePomodoroStore';

function formatSeconds(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')} : ${String(seconds).padStart(2, '0')}`;
}

function modeLabel(mode) {
  if (mode === 'short_break') return 'Short Break';
  if (mode === 'long_break') return 'Long Break';
  return 'Focus';
}

function daysUntil(date) {
  if (!date) return null;
  const today = new Date();
  const target = new Date(`${date}T00:00:00`);
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target - today) / 86400000);
}

function quarterDaysLeft(quarter) {
  if (!quarter?.endMonth) return 0;
  const [year, month] = quarter.endMonth.split('-').map(Number);
  const end = new Date(year, month, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(Math.ceil((end - today) / 86400000), 0);
}

function priorityVariant(priority) {
  return priority === 'Urgent' ? 'warning' : 'neutral';
}

function statusVariant(status) {
  if (status === 'Blocked') return 'warning';
  if (status === 'Done') return 'positive';
  return 'accent';
}

function DashboardSkeleton() {
  return (
    <PageWrapper>
      <div className="dashboard-reference">
        <Card className="p-6"><div className="skeleton h-24 rounded-[var(--radius-md)]" /></Card>
        <div className="dashboard-board">
          <Card className="p-5"><div className="skeleton h-96 rounded-[var(--radius-md)]" /></Card>
          <Card className="p-5"><div className="skeleton h-96 rounded-[var(--radius-md)]" /></Card>
        </div>
      </div>
    </PageWrapper>
  );
}

function MetricStrip({ icon: Icon, label, value, tone = 'accent' }) {
  const iconTone = tone === 'positive' || tone === 'warning' || tone === 'lux' ? tone : '';

  return (
    <div className="signal-tile">
      <div className="flex items-center justify-between gap-3">
        <span className="section-kicker">{label}</span>
        <span className={`metric-icon h-9 w-9 ${iconTone}`}>
          <Icon size={16} />
        </span>
      </div>
      <div className="mono-number text-xl font-semibold text-[var(--text-primary)]">{value}</div>
    </div>
  );
}

function TaskCard({ task, featured = false, onToggleTask }) {
  return (
    <div className={`premium-list-item ${featured ? 'task-card-featured' : ''} p-4`}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="filter-dot" />
          <span className="text-xs font-bold text-[var(--accent-soft)]">Today</span>
        </div>
        {task.project_name ? <Badge variant="accent">{task.project_name}</Badge> : null}
      </div>
      <div className="flex items-start gap-4">
        <button
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-sm)] border transition ${
            task.completed
              ? 'border-[var(--positive-border)] bg-[var(--positive-muted)] text-[var(--positive)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent-soft)]'
          }`}
          onClick={() => onToggleTask(task)}
          aria-label={task.completed ? 'Mark task incomplete' : 'Mark task complete'}
        >
          {task.completed ? <Check size={17} /> : null}
        </button>
        <div className="min-w-0 flex-1">
          <div className={`font-display text-lg font-semibold ${task.completed ? 'line-through text-[var(--text-muted)]' : ''}`}>{task.title}</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">
            {task.description || 'Keep the next action specific enough to finish today.'}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge variant={priorityVariant(task.priority)}>{task.priority}</Badge>
            <Badge>{task.category}</Badge>
            {task.project_name ? null : <Badge variant="accent">Personal Dashboard</Badge>}
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyTaskCard() {
  return (
    <div className="premium-list-item task-card-featured p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="filter-dot" />
        <span className="text-xs font-bold text-[var(--accent-soft)]">Today</span>
      </div>
      <div className="font-display text-xl font-semibold">No tasks scheduled yet</div>
      <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--text-secondary)]">
        Add one focused task and it will appear here in this board.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Badge variant="accent">Focus ready</Badge>
        <Badge>Personal Dashboard</Badge>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data, loading, error, updateFocusStatement, toggleTask, quickAddTask } = useDashboard();
  const pomodoro = usePomodoroStore();
  const [focusDraft, setFocusDraft] = useState('');
  const [quickTask, setQuickTask] = useState('');
  const [chatPopupOpen, setChatPopupOpen] = useState(false);

  useEffect(() => {
    if (data) setFocusDraft(data.focusStatement || '');
  }, [data?.focusStatement]);

  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  const netWorth = useMemo(
    () => (data?.accounts || []).reduce((sum, account) => sum + Number(account.balance || 0), 0),
    [data?.accounts]
  );
  const completedTasks = (data?.todayTasks || []).filter((task) => task.completed).length;
  const totalTasks = data?.todayTasks?.length || 0;
  const taskCompletionRate = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const currentLearning = data?.currentLearning?.[0] || null;
  const quarterLeft = quarterDaysLeft(data?.goalStats?.quarter);
  const weeklySpendChange = Number(data?.weeklySpend?.changePercent || 0);
  const timerTotalSeconds = Number(
    (pomodoro.mode === 'short_break'
      ? pomodoro.settings.short_break
      : pomodoro.mode === 'long_break'
        ? pomodoro.settings.long_break
        : pomodoro.settings.focus_duration) || 25
  ) * 60;
  const timerProgress = timerTotalSeconds
    ? Math.max(0, Math.min(100, Math.round(((timerTotalSeconds - pomodoro.secondsLeft) / timerTotalSeconds) * 100)))
    : 0;

  if (loading && !data) return <DashboardSkeleton />;

  async function saveFocus() {
    try {
      await updateFocusStatement(focusDraft);
    } catch (saveError) {
      toast.error(saveError.message);
    }
  }

  async function submitQuickTask(event) {
    event.preventDefault();
    try {
      await quickAddTask(quickTask);
      setQuickTask('');
      toast.success('Task added');
    } catch (taskError) {
      toast.error(taskError.message);
    }
  }

  async function onToggleTask(task) {
    try {
      await toggleTask(task);
    } catch (taskError) {
      toast.error(taskError.message);
    }
  }

  return (
    <PageWrapper>
      <div className="dashboard-reference">
        <div className="dashboard-topbar">
          <div className="breadcrumb-chip">
            <Home size={15} />
            <span>Home</span>
            <span>/</span>
            <span>Dashboard</span>
            <span>/</span>
            <CalendarDays size={15} />
            <span>{data ? format(new Date(`${data.today}T00:00:00`), 'd MMM') : 'Today'}</span>
          </div>
          <div className="topbar-actions">
            <Link to="/clients" className="avatar-stack" aria-label="Add client">
              <span className="avatar-dot avatar-one">A</span>
              <span className="avatar-dot avatar-two">D</span>
              <span className="avatar-dot avatar-three">P</span>
              <span className="avatar-button">
                <Plus size={16} />
              </span>
              <span className="sidebar-label text-xs text-[var(--text-secondary)]">Add client</span>
            </Link>
            <button className="icon-orb" type="button" aria-label="Open AI chat" onClick={() => setChatPopupOpen(true)}>
              <BotMessageSquare size={18} />
            </button>
          </div>
        </div>

        {chatPopupOpen ? (
          <div className="fixed right-4 top-24 z-50 w-[min(440px,calc(100vw-2rem))] lg:right-8">
            <Card className="overflow-hidden p-0">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-surface)] p-4">
                <div>
                  <div className="section-kicker">AI Assistant</div>
                  <div className="font-display text-base font-semibold">Dashboard chat</div>
                </div>
                <button
                  className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  type="button"
                  aria-label="Close AI chat"
                  onClick={() => setChatPopupOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <ChatPanel compact className="max-h-[620px]" />
            </Card>
          </div>
        ) : null}

        <div className="dashboard-board">
          <section className="board-main">
            <div className="hero-copy">
              <h1 className="hero-title">
                <span>Make Things</span> Simple !
              </h1>
              <p className="hero-subtitle">
                Management and planning in a simple, attractive style for your money, tasks, focus sessions, learning, and goals.
              </p>
            </div>

            <form className="filter-row" onSubmit={submitQuickTask}>
              <span className="filter-pill"><span className="filter-dot" /> To do</span>
              <span className="filter-pill">Work</span>
              <span className="filter-pill">High priority</span>
              <span className="filter-pill"><SlidersHorizontal size={16} /></span>
              <input
                className="input task-quick-input"
                value={quickTask}
                onChange={(event) => setQuickTask(event.target.value)}
                placeholder="New focused task"
              />
              <Button type="submit" icon={Plus} disabled={!quickTask.trim()} className="task-submit-button rounded-full px-6">
                New task
              </Button>
            </form>

            <div className="grid gap-3">
              {(data?.todayTasks || []).map((task, index) => (
                <TaskCard key={task.id} task={task} featured={index === 0} onToggleTask={onToggleTask} />
              ))}
              {!data?.todayTasks?.length ? <EmptyTaskCard /> : null}
            </div>

            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="section-kicker">Focus timer</div>
                  <h2 className="font-display mt-1 text-xl font-semibold">Pomodoro Timer</h2>
                </div>
                <Badge variant="accent">Today: {pomodoro.stats.today.sessions} sessions - {pomodoro.stats.today.minutes} min</Badge>
              </div>
              {!pomodoro.isRunning && !pomodoro.completing ? (
                <input
                  className="input mb-5 text-center font-semibold"
                  value={pomodoro.currentLabel}
                  onChange={(event) => pomodoro.setSetup('currentLabel', event.target.value)}
                  placeholder="Session label"
                />
              ) : (
                <div className="mb-5 text-sm text-[var(--text-secondary)]">{pomodoro.currentLabel || 'Focus session'}</div>
              )}
              <div className="grid items-center gap-5 md:grid-cols-[220px_1fr]">
                <div className="timer-ring" style={{ background: `conic-gradient(var(--accent) ${timerProgress}%, var(--bg-input) 0)` }}>
                  <div className="timer-ring-inner">
                    <div>
                      <div className="section-kicker">{modeLabel(pomodoro.mode)}</div>
                      <div className="mono-number mt-3 text-4xl font-semibold leading-none">{formatSeconds(pomodoro.secondsLeft)}</div>
                      <div className="mt-3 text-sm text-[var(--text-secondary)]">{timerProgress}% elapsed</div>
                    </div>
                  </div>
                </div>
                <div className="grid gap-3">
                  <ProgressBar value={timerProgress} />
                  <div className="flex flex-wrap gap-3">
                    <Button
                      icon={pomodoro.isRunning ? Pause : Play}
                      disabled={pomodoro.completing}
                      onClick={pomodoro.isRunning ? pomodoro.pause : pomodoro.start}
                    >
                      {pomodoro.isRunning ? 'Pause' : 'Start'}
                    </Button>
                    <Button variant="secondary" icon={RotateCcw} disabled={pomodoro.completing} onClick={pomodoro.reset}>
                      Reset
                    </Button>
                  </div>
                  <div className="text-sm text-[var(--text-secondary)]">
                    Session {pomodoro.sessionCount + 1}/{pomodoro.settings.sessions_before_long_break}
                  </div>
                </div>
              </div>
            </Card>

            <div className="dashboard-metrics-grid">
              <MetricStrip
                icon={WalletCards}
                label="Net worth"
                value={<CountUp end={netWorth} duration={1.2} decimals={3} formattingFn={(value) => currency(value)} />}
              />
              <MetricStrip
                icon={TrendingUp}
                label="Month net"
                tone={(data?.monthSummary?.net || 0) >= 0 ? 'positive' : 'warning'}
                value={currency(data?.monthSummary?.net, { sign: true })}
              />
              <MetricStrip icon={CircleCheckBig} label="Task completion" tone="positive" value={`${taskCompletionRate}%`} />
              <MetricStrip icon={Flame} label="Quarter left" tone="lux" value={`${quarterLeft} days`} />
            </div>

            <Card className="dashboard-projects-panel p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold">Projects</h2>
                <Activity size={18} className="text-[var(--accent-soft)]" />
              </div>
              <div className="grid gap-3">
                {(data?.activeProjects || []).slice(0, 3).map((project) => {
                  const days = daysUntil(project.deadline);
                  return (
                    <Link key={project.id} to={`/projects/${project.id}`} className="premium-list-item flex items-center justify-between gap-3 p-3">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{project.name}</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Badge variant={statusVariant(project.status)}>{project.status}</Badge>
                          {project.deadline ? <Badge>{days < 0 ? `${Math.abs(days)} overdue` : `${days} days`}</Badge> : null}
                        </div>
                      </div>
                      <ArrowRight size={16} className="text-[var(--text-muted)]" />
                    </Link>
                  );
                })}
                {!data?.activeProjects?.length ? (
                  <div className="empty-state p-4 text-sm">No active or blocked projects.</div>
                ) : null}
              </div>
            </Card>
          </section>

          <aside className="board-side">
            <Card className="side-card p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <div className="section-kicker">Today note</div>
                  <h2 className="font-display mt-1 text-lg font-semibold">Daily intention</h2>
                </div>
              </div>
              <input
                className="input"
                maxLength={120}
                value={focusDraft}
                onBlur={saveFocus}
                onChange={(event) => setFocusDraft(event.target.value)}
                placeholder="Going to the company and planning meetings..."
              />
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
                <Timer size={15} className="text-[var(--accent-soft)]" />
                <span>{completedTasks} of {totalTasks} tasks completed</span>
              </div>
            </Card>

            <Card className="side-card p-5">
              <div className="mb-4">
                <h2 className="font-display text-lg font-semibold">My files</h2>
              </div>
              <div className="file-visual">
                <div className="floating-file">
                  <span className="metric-icon h-9 w-9"><Folder size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="h-2.5 rounded-full bg-[var(--bg-veil-strong)]" />
                    <div className="mt-2 h-2.5 w-2/3 rounded-full bg-[var(--bg-veil-strong)]" />
                  </div>
                </div>
              </div>
              <p className="mt-4 text-center text-sm text-[var(--text-secondary)]">
                {data?.modulePulse?.notes || 0} notes, {data?.modulePulse?.ideas || 0} ideas, {data?.modulePulse?.skills || 0} skills
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <span className="metric-icon h-9 w-9"><FileText size={15} /></span>
                  <span className="metric-icon h-9 w-9"><BookOpen size={15} /></span>
                  <span className="metric-icon h-9 w-9"><BriefcaseBusiness size={15} /></span>
                </div>
                <Link to="/notes">
                  <Button variant="secondary" icon={Plus}>Add file</Button>
                </Link>
              </div>
            </Card>

            <Card className="side-card p-5">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Activity</h2>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    {totalTasks} tasks tracked - {weeklySpendChange >= 0 ? 'up' : 'down'} {Math.abs(weeklySpendChange)}% spend trend
                  </p>
                </div>
                <Badge variant="accent">{taskCompletionRate}%</Badge>
              </div>
              <MiniBarChart data={data?.taskStats?.thisWeek || []} />
              <div className="activity-arc mt-4" />
            </Card>
          </aside>
        </div>
      </div>
    </PageWrapper>
  );
}
