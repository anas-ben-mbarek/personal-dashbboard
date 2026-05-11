import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Pause, Play, RotateCcw, Settings } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { MiniBarChart } from '../../components/charts/MiniBarChart';
import { api } from '../../lib/api';
import { displayDate } from '../../lib/formatters';
import { usePomodoro } from '../../hooks/usePomodoro';
import { useProjects } from '../../hooks/useProjects';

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

function SettingsModal({ open, settings, onClose, onSave }) {
  const [draft, setDraft] = useState(settings);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  function update(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    const body = {
      focus_duration: Number(draft.focus_duration),
      short_break: Number(draft.short_break),
      long_break: Number(draft.long_break),
      sessions_before_long_break: Number(draft.sessions_before_long_break),
      sound_enabled: draft.sound_enabled ? 1 : 0
    };
    if (
      !body.focus_duration ||
      !body.short_break ||
      !body.long_break ||
      !body.sessions_before_long_break
    ) {
      toast.error('All timer values must be positive numbers');
      return;
    }
    try {
      await onSave(body);
      toast.success('Pomodoro settings saved');
      onClose();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title="Pomodoro Settings" onClose={onClose} width="max-w-lg">
      <form className="form-grid" onSubmit={submit}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Focus minutes</label>
            <input className="input" type="number" min="1" value={draft.focus_duration} onChange={(event) => update('focus_duration', event.target.value)} />
          </div>
          <div className="field">
            <label>Short break</label>
            <input className="input" type="number" min="1" value={draft.short_break} onChange={(event) => update('short_break', event.target.value)} />
          </div>
          <div className="field">
            <label>Long break</label>
            <input className="input" type="number" min="1" value={draft.long_break} onChange={(event) => update('long_break', event.target.value)} />
          </div>
          <div className="field">
            <label>Cycle length</label>
            <input className="input" type="number" min="1" value={draft.sessions_before_long_break} onChange={(event) => update('sessions_before_long_break', event.target.value)} />
          </div>
        </div>
        <label className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <input type="checkbox" checked={Boolean(draft.sound_enabled)} onChange={(event) => update('sound_enabled', event.target.checked ? 1 : 0)} />
          Sound enabled
        </label>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save Settings</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Pomodoro() {
  const pomodoro = usePomodoro();
  const projects = useProjects({ sort: 'created' });
  const [topics, setTopics] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    api.learning.list().then(setTopics).catch((error) => toast.error(error.message));
  }, []);

  useEffect(() => {
    if (pomodoro.error) toast.error(pomodoro.error);
  }, [pomodoro.error]);

  const linkedProject = useMemo(
    () => projects.find((project) => Number(project.id) === Number(pomodoro.currentProjectId)),
    [projects, pomodoro.currentProjectId]
  );

  const dots = Array.from(
    { length: Number(pomodoro.settings.sessions_before_long_break || 4) },
    (_, index) => index < pomodoro.sessionCount
  );

  function updateSetup(field, value) {
    pomodoro.setSetup(field, value === '' ? null : value);
  }

  return (
    <PageWrapper
      title="Pomodoro"
      subtitle="Focused sessions linked to projects and learning topics."
      action={<Button variant="secondary" icon={Settings} onClick={() => setSettingsOpen(true)}>Settings</Button>}
    >
      {!pomodoro.isRunning && !pomodoro.completing ? (
        <Card className="p-5">
          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr_1fr]">
            <div className="field">
              <label>What are you working on?</label>
              <input
                className="input"
                value={pomodoro.currentLabel}
                onChange={(event) => pomodoro.setSetup('currentLabel', event.target.value)}
                placeholder="Session label"
              />
            </div>
            <div className="field">
              <label>Link project</label>
              <select
                className="input"
                value={pomodoro.currentProjectId || ''}
                onChange={(event) => updateSetup('currentProjectId', event.target.value ? Number(event.target.value) : null)}
              >
                <option value="">No project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Link topic</label>
              <select
                className="input"
                value={pomodoro.currentTopicId || ''}
                onChange={(event) => updateSetup('currentTopicId', event.target.value ? Number(event.target.value) : null)}
              >
                <option value="">No topic</option>
                {topics.map((topic) => (
                  <option key={topic.id} value={topic.id}>{topic.name}</option>
                ))}
              </select>
            </div>
          </div>
        </Card>
      ) : null}

      <Card className="p-8 text-center">
        <div className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--text-muted)]">{modeLabel(pomodoro.mode)}</div>
        <div className="mono-number mt-4 text-7xl font-semibold leading-none text-[var(--text-primary)] md:text-8xl">
          {formatSeconds(pomodoro.secondsLeft)}
        </div>
        {linkedProject ? (
          <div className="mt-4 flex justify-center">
            <Badge variant="accent">{linkedProject.name}</Badge>
          </div>
        ) : null}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button
            icon={pomodoro.isRunning ? Pause : Play}
            disabled={pomodoro.completing}
            onClick={pomodoro.isRunning ? pomodoro.pause : pomodoro.start}
            className="min-w-32"
          >
            {pomodoro.isRunning ? 'Pause' : 'Start'}
          </Button>
          <Button variant="secondary" icon={RotateCcw} disabled={pomodoro.completing} onClick={pomodoro.reset}>
            Reset
          </Button>
        </div>
        <div className="mt-6 flex justify-center gap-2">
          {dots.map((filled, index) => (
            <span
              key={index}
              className={`h-3 w-3 rounded-full border ${
                filled
                  ? 'border-[var(--accent)] bg-[var(--accent)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
              }`}
            />
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Today</div>
          <div className="mt-3 text-2xl font-semibold">{pomodoro.stats.today.sessions} sessions</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">{pomodoro.stats.today.minutes} min focus</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">All Time</div>
          <div className="mt-3 text-2xl font-semibold">{pomodoro.stats.allTime.sessions} sessions</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">{pomodoro.stats.allTime.hours} hours focus</div>
        </Card>
        <Card className="p-5">
          <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Streak</div>
          <div className="mt-3 text-2xl font-semibold">{pomodoro.stats.streak} days</div>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">Consecutive focus days</div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">This Week</h2>
          <span className="text-sm text-[var(--text-secondary)]">Sessions per day</span>
        </div>
        <div className="mt-3">
          <MiniBarChart data={pomodoro.stats.thisWeek} />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] p-5">
          <h2 className="font-semibold">Recent Sessions</h2>
          <span className="text-sm text-[var(--text-secondary)]">Page {pomodoro.sessions.page} of {pomodoro.sessions.totalPages}</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <tbody>
              {pomodoro.sessions.rows.map((session) => (
                <tr key={session.id}>
                  <td>{displayDate(session.started_at)}</td>
                  <td>{session.label || modeLabel(session.type)}</td>
                  <td>{session.duration} min</td>
                  <td>{session.project_name ? <Badge variant="accent">{session.project_name}</Badge> : <span className="text-[var(--text-muted)]">No project</span>}</td>
                  <td>{session.topic_name ? <Badge>{session.topic_name}</Badge> : null}</td>
                </tr>
              ))}
              {!pomodoro.sessions.rows.length ? (
                <tr>
                  <td colSpan="5" className="text-center">No completed sessions yet.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end gap-2 p-4">
          <Button
            variant="secondary"
            disabled={pomodoro.sessions.page <= 1}
            onClick={() => pomodoro.loadSessions({ page: pomodoro.sessions.page - 1, limit: pomodoro.sessions.limit })}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={pomodoro.sessions.page >= pomodoro.sessions.totalPages}
            onClick={() => pomodoro.loadSessions({ page: pomodoro.sessions.page + 1, limit: pomodoro.sessions.limit })}
          >
            Next
          </Button>
        </div>
      </Card>

      <SettingsModal
        open={settingsOpen}
        settings={pomodoro.settings}
        onClose={() => setSettingsOpen(false)}
        onSave={pomodoro.updateSettings}
      />
    </PageWrapper>
  );
}
