import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { CheckCircle2, Goal, ListChecks, Plus, Trophy } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { DonutChart } from '../../components/charts/DonutChart';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useGoals } from '../../hooks/useGoals';

function monthLabel(month) {
  if (!month) return 'No month';
  return format(parseISO(`${month}-01`), 'MMMM yyyy');
}

function GoalDashboardSkeleton() {
  return (
    <PageWrapper title="Goals" subtitle="Loading goal system.">
      <Card className="p-5"><div className="skeleton h-72 rounded-[var(--radius-sm)]" /></Card>
      <Card className="p-5"><div className="skeleton h-56 rounded-[var(--radius-sm)]" /></Card>
    </PageWrapper>
  );
}

export default function GoalsDashboard() {
  const { goals, stats, loading, statsLoading } = useGoals({ status: 'Active' });
  const quarterMilestones = stats?.currentQuarterMilestones || [];
  const achieved = stats?.achievedGoalsThisYear || [];

  if ((loading || statsLoading) && !stats) return <GoalDashboardSkeleton />;

  return (
    <PageWrapper
      title="Goals"
      subtitle="Long-term direction, quarterly milestones, and current progress."
      action={
        <Link to="/goals/all">
          <Button icon={Plus}>All Goals</Button>
        </Link>
      }
    >
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Goal size={18} className="text-[var(--accent)]" />
            <h2 className="font-semibold">Active Goals ({stats?.activeCount || goals.length})</h2>
          </div>
          <Link className="text-sm font-semibold text-[var(--accent)]" to="/goals/all">Manage</Link>
        </div>
        <div className="grid gap-3">
          {goals.map((goal) => (
            <Link
              key={goal.id}
              to="/goals/all"
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 transition hover:bg-[var(--bg-hover)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold">{goal.title}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant="accent">{goal.category}</Badge>
                    {goal.target_date ? <Badge>Due {format(parseISO(goal.target_date), 'MMM d')}</Badge> : null}
                  </div>
                </div>
                <span className="mono-number text-sm text-[var(--text-secondary)]">{goal.progress}%</span>
              </div>
              <ProgressBar value={goal.progress} className="mt-3" />
            </Link>
          ))}
          {!goals.length ? (
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm text-[var(--text-secondary)]">
              No active goals yet.
            </div>
          ) : null}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Trophy size={18} className="text-[var(--positive)]" />
            <h2 className="font-semibold">Achieved This Year: {stats?.achievedThisYear || 0}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {achieved.map((goal) => (
              <Badge key={goal.id} variant="positive">{goal.title}</Badge>
            ))}
            {!achieved.length ? <span className="text-sm text-[var(--text-secondary)]">No achieved goals this year.</span> : null}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <ListChecks size={18} className="text-[var(--accent)]" />
            <h2 className="font-semibold">Current Quarter: {stats?.quarter?.label || 'Current Quarter'}</h2>
          </div>
          <div className="grid gap-3">
            {quarterMilestones.map((milestone) => (
              <div key={milestone.id} className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
                <div className={`grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-sm)] border ${
                  milestone.status === 'done'
                    ? 'border-[var(--positive-border)] bg-[var(--positive-muted)] text-[var(--positive)]'
                    : 'border-[var(--border-strong)] text-[var(--text-muted)]'
                }`}>
                  {milestone.status === 'done' ? <CheckCircle2 size={16} /> : null}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold">{milestone.title}</div>
                  <div className="mt-1 text-sm text-[var(--text-secondary)]">{milestone.goal_title} · {monthLabel(milestone.month)}</div>
                </div>
              </div>
            ))}
            {!quarterMilestones.length ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm text-[var(--text-secondary)]">
                No milestones are scheduled for this quarter.
              </div>
            ) : null}
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="font-semibold">Goals by Category</h2>
        {stats?.byCategory?.length ? (
          <DonutChart data={stats.byCategory} valueFormatter={(value) => `${value} goals`} />
        ) : (
          <div className="mt-4 text-sm text-[var(--text-secondary)]">No goal categories yet.</div>
        )}
      </Card>
    </PageWrapper>
  );
}
