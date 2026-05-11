import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { FolderKanban } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { BarChart } from '../../components/charts/BarChart';
import { DonutChart } from '../../components/charts/DonutChart';
import { currency, displayDate } from '../../lib/formatters';
import { useProjectStore } from '../../store/useProjectStore';
import { deadlineInfo, minutesLabel, priorityVariant, statusVariant } from './projectUtils';

function ProjectRows({ title, projects, empty, danger = false }) {
  return (
    <Card className={`p-5 ${danger ? 'border-[var(--negative-border)]' : ''}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <span className="text-sm text-[var(--text-secondary)]">{projects.length}</span>
      </div>
      <div className="grid gap-3">
        {projects.map((project) => {
          const deadline = deadlineInfo(project.deadline, project.status);
          return (
            <Link
              key={project.id}
              to={`/projects/${project.id}`}
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 transition hover:bg-[var(--bg-hover)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{project.name}</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge variant={statusVariant(project.status)}>{project.status}</Badge>
                    <Badge variant={priorityVariant(project.priority)}>{project.priority}</Badge>
                    {project.deadline ? <Badge variant={deadline.variant}>{deadline.label}</Badge> : null}
                  </div>
                </div>
                {project.deadline ? <span className="text-sm text-[var(--text-secondary)]">{displayDate(project.deadline)}</span> : null}
              </div>
            </Link>
          );
        })}
        {!projects.length ? <div className="text-sm text-[var(--text-secondary)]">{empty}</div> : null}
      </div>
    </Card>
  );
}

export default function ProjectDashboard() {
  const stats = useProjectStore((state) => state.stats);
  const loadStats = useProjectStore((state) => state.loadStats);

  useEffect(() => {
    loadStats().catch((error) => toast.error(error.message));
  }, [loadStats]);

  return (
    <PageWrapper
      title="Projects"
      subtitle="Delivery, deadlines, revenue, and focus time by project."
      action={
        <Link to="/projects/all">
          <Button icon={FolderKanban}>All Projects</Button>
        </Link>
      }
    >
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active" value={stats.summary.active} prefixCurrency={false} tone="accent" />
        <StatCard label="Blocked" value={stats.summary.blocked} prefixCurrency={false} tone={stats.summary.blocked ? 'negative' : 'neutral'} />
        <StatCard label="Done This Month" value={stats.summary.doneThisMonth} prefixCurrency={false} tone="positive" />
        <StatCard label="Overdue" value={stats.summary.overdue} prefixCurrency={false} tone={stats.summary.overdue ? 'negative' : 'neutral'} />
      </div>

      {stats.blockedProjects.length ? (
        <ProjectRows title="Blocked Projects" projects={stats.blockedProjects} empty="No blocked projects." danger />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <ProjectRows title="Overdue" projects={stats.overdueProjects} empty="No overdue projects." danger={Boolean(stats.overdueProjects.length)} />
        <ProjectRows title="Upcoming Deadlines" projects={stats.upcomingDeadlines} empty="No deadlines in the next 7 days." />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-semibold">Time Spent Per Project</h2>
            <span className="text-sm text-[var(--text-secondary)]">Focus minutes</span>
          </div>
          {stats.timeByProject.length ? (
            <BarChart
              data={stats.timeByProject}
              labelKey="name"
              valueFormatter={(value) => minutesLabel(value)}
            />
          ) : (
            <div className="text-sm text-[var(--text-secondary)]">No project-linked focus sessions yet.</div>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Revenue Tracker</h2>
          <div className="mono-number mt-5 text-4xl font-semibold text-[var(--positive)]">{currency(stats.revenue)}</div>
          <div className="mt-2 text-sm text-[var(--text-secondary)]">Freelance project revenue</div>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="font-semibold">Status Distribution</h2>
        {stats.statusDistribution.length ? (
          <DonutChart data={stats.statusDistribution} valueFormatter={(value) => `${value} projects`} />
        ) : (
          <div className="mt-4 text-sm text-[var(--text-secondary)]">No projects yet.</div>
        )}
      </Card>
    </PageWrapper>
  );
}
