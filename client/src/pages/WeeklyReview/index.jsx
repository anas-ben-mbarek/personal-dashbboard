import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { BookOpen, BriefcaseBusiness, CalendarDays, ChevronLeft, ChevronRight, History, Save, Star, Target, Timer, WalletCards } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { currency } from '../../lib/formatters';
import { useCurrentReview, useReviewHistory } from '../../hooks/useReviews';

const questions = [
  ['accomplished', 'What did I accomplish this week?'],
  ['blockers', 'What blocked or slowed me down?'],
  ['learned', 'What did I learn?'],
  ['energy_notes', 'How was my energy and focus level?'],
  ['next_week_focus', 'What is my primary focus for next week?']
];

const moodLabels = {
  1: 'Exhausted',
  2: 'Drained',
  3: 'Steady',
  4: 'Focused',
  5: 'Energized'
};

function weekLabel(review) {
  if (!review) return '';
  const start = parseISO(review.week_start);
  const end = parseISO(review.week_end);
  return `${format(start, 'MMM d')} - ${format(end, 'MMM d, yyyy')}`;
}

function withinSevenDays(review) {
  if (!review) return false;
  const end = new Date(`${review.week_end}T23:59:59`);
  return Date.now() - end.getTime() <= 7 * 86400000;
}

function AutoTextarea({ value, onChange, onBlur, disabled }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    ref.current.style.height = 'auto';
    ref.current.style.height = `${ref.current.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      className="input min-h-0 resize-none overflow-hidden py-3 leading-6"
      rows={1}
      value={value || ''}
      disabled={disabled}
      onBlur={onBlur}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function ReviewSkeleton() {
  return (
    <PageWrapper title="Weekly Review" subtitle="Loading this week's review.">
      <div className="grid gap-4 xl:grid-cols-[1.25fr_0.85fr]">
        <Card className="p-5"><div className="skeleton h-96 rounded-[var(--radius-sm)]" /></Card>
        <Card className="p-5"><div className="skeleton h-96 rounded-[var(--radius-sm)]" /></Card>
      </div>
    </PageWrapper>
  );
}

function MoodStars({ value, onChange, disabled }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((rating) => (
          <button
            key={rating}
            className="grid h-9 w-9 place-items-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)] disabled:cursor-default disabled:hover:bg-transparent"
            disabled={disabled}
            onClick={() => onChange(rating)}
            aria-label={`Set mood to ${rating}`}
          >
            <Star
              size={19}
              style={rating <= Number(value || 0) ? { fill: 'var(--accent)', color: 'var(--accent)' } : undefined}
            />
          </button>
        ))}
      </div>
      <span className="text-sm text-[var(--text-secondary)]">
        {value ? `${value} - ${moodLabels[value]}` : 'No rating yet'}
      </span>
    </div>
  );
}

function ReviewEditor({ review, draft, setDraft, onSaveField, readOnly }) {
  if (!review) return null;
  return (
    <Card className="p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Week of {weekLabel(review)}</h2>
          <div className="mt-1 text-sm text-[var(--text-secondary)]">
            {readOnly ? 'Read-only review' : 'Autosaves when each answer loses focus'}
          </div>
        </div>
        <Badge variant={readOnly ? 'neutral' : 'accent'}>{readOnly ? 'Locked' : 'Editable'}</Badge>
      </div>
      <div className="grid gap-5">
        {questions.map(([field, label]) => (
          <div className="field" key={field}>
            <label>{label}</label>
            <AutoTextarea
              value={draft[field]}
              disabled={readOnly}
              onBlur={() => onSaveField(field)}
              onChange={(value) => setDraft((current) => ({ ...current, [field]: value }))}
            />
          </div>
        ))}
        <div className="field">
          <label>Mood and energy rating</label>
          <MoodStars
            value={draft.mood_rating}
            disabled={readOnly}
            onChange={(rating) => {
              setDraft((current) => ({ ...current, mood_rating: rating }));
              onSaveField('mood_rating', rating);
            }}
          />
        </div>
      </div>
    </Card>
  );
}

function DataLine({ label, value, icon: Icon }) {
  return (
    <div className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
      <Icon size={17} className="mt-0.5 shrink-0 text-[var(--accent)]" />
      <div>
        <div className="text-xs font-bold uppercase text-[var(--text-muted)]">{label}</div>
        <div className="mt-1 text-sm text-[var(--text-secondary)]">{value}</div>
      </div>
    </div>
  );
}

function AutoDataPanel({ data }) {
  if (!data) {
    return (
      <Card className="p-5">
        <div className="skeleton h-80 rounded-[var(--radius-sm)]" />
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Auto-Data Panel</h2>
        <Badge variant="accent">Live DB</Badge>
      </div>
      <div className="grid gap-3">
        <DataLine
          icon={Target}
          label="Tasks"
          value={`${data.tasks.planned} planned · ${data.tasks.completed} completed (${data.tasks.rate}%)`}
        />
        <DataLine
          icon={Timer}
          label="Pomodoro"
          value={`${data.pomodoro.sessions} sessions · ${data.pomodoro.hours} hours`}
        />
        <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center gap-3">
            <WalletCards size={17} className="text-[var(--accent)]" />
            <div>
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Finance</div>
              <div className="mt-1 text-sm text-[var(--text-secondary)]">Spent: {currency(-data.finance.spent)}</div>
            </div>
          </div>
          {data.finance.byCategory.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {data.finance.byCategory.map((category) => (
                <Badge key={category.name}>{category.name} {currency(category.amount)}</Badge>
              ))}
            </div>
          ) : null}
        </div>
        <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
          <div className="flex items-center gap-3">
            <BriefcaseBusiness size={17} className="text-[var(--accent)]" />
            <div>
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Projects</div>
              <div className="mt-1 text-sm text-[var(--text-secondary)]">{data.projects.changes.length} status changes this week</div>
            </div>
          </div>
          <div className="mt-3 grid gap-2">
            {data.projects.changes.slice(0, 5).map((change) => (
              <div key={change.id} className="text-sm text-[var(--text-secondary)]">
                {change.project_name}: {change.from_status || 'New'} -&gt; {change.to_status}
              </div>
            ))}
            {!data.projects.changes.length ? (
              <div className="text-sm text-[var(--text-secondary)]">No project status changes.</div>
            ) : null}
          </div>
        </div>
        <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
          <div className="mb-3 flex items-center gap-3">
            <BookOpen size={17} className="text-[var(--accent)]" />
            <div>
              <div className="text-xs font-bold uppercase text-[var(--text-muted)]">Learning</div>
              <div className="mt-1 text-sm text-[var(--text-secondary)]">Current topic progress snapshot</div>
            </div>
          </div>
          <div className="grid gap-3">
            {data.learning.map((topic) => (
              <div key={topic.id}>
                <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                  <span>{topic.name}</span>
                  <span className="mono-number text-[var(--text-secondary)]">{topic.to_progress}%</span>
                </div>
                <ProgressBar value={topic.to_progress} />
              </div>
            ))}
            {!data.learning.length ? <div className="text-sm text-[var(--text-secondary)]">No learning topics yet.</div> : null}
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function WeeklyReview() {
  const [mode, setMode] = useState('current');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [selectedData, setSelectedData] = useState(null);
  const [draft, setDraft] = useState({});
  const { review, weekData, loading, error, saveReview, loadWeekData } = useCurrentReview();
  const history = useReviewHistory({ page, search });

  useEffect(() => {
    if (review && mode === 'current') setDraft(review);
  }, [review, mode]);

  useEffect(() => {
    if (selected && mode === 'history') setDraft(selected);
  }, [selected, mode]);

  useEffect(() => {
    if (error) toast.error(error);
    if (history.error) toast.error(history.error);
  }, [error, history.error]);

  if (loading && !review) return <ReviewSkeleton />;

  const activeReview = mode === 'history' && selected ? selected : review;
  const activeWeekData = mode === 'history' && selected ? selectedData : weekData;
  const readOnly = mode === 'history' && selected ? !withinSevenDays(selected) : false;

  async function saveField(field, explicitValue) {
    if (!activeReview || readOnly) return;
    const value = explicitValue !== undefined ? explicitValue : draft[field];
    try {
      const saved = await saveReview(activeReview.week_start, { [field]: value });
      if (mode === 'history') setSelected(saved);
    } catch (saveError) {
      toast.error(saveError.message);
    }
  }

  async function openHistoryReview(row) {
    setSelected(row);
    setSelectedData(null);
    try {
      const data = await loadWeekData(row.week_start, false);
      setSelectedData(data);
    } catch (loadError) {
      toast.error(loadError.message);
    }
  }

  return (
    <PageWrapper
      title="Weekly Review"
      subtitle={mode === 'current' ? `Week of ${weekLabel(review)}` : 'Search and revisit past weekly reviews.'}
      action={
        <Button
          variant="secondary"
          icon={mode === 'current' ? History : CalendarDays}
          onClick={() => {
            setMode(mode === 'current' ? 'history' : 'current');
            setSelected(null);
          }}
        >
          {mode === 'current' ? 'History' : 'This Week'}
        </Button>
      }
    >
      {mode === 'history' && !selected ? (
        <Card className="p-5">
          <div className="toolbar mb-4">
            <input
              className="input max-w-xl"
              value={search}
              onChange={(event) => {
                setPage(1);
                setSearch(event.target.value);
              }}
              placeholder="Search review text"
            />
            <div className="flex gap-2">
              <Button variant="secondary" icon={ChevronLeft} disabled={page <= 1} onClick={() => setPage(page - 1)} />
              <Button
                variant="secondary"
                icon={ChevronRight}
                disabled={page >= history.history.totalPages}
                onClick={() => setPage(page + 1)}
              />
            </div>
          </div>
          {history.loading ? <div className="skeleton h-56 rounded-[var(--radius-sm)]" /> : null}
          {!history.loading ? (
            <div className="grid gap-3">
              {history.history.rows.map((row) => (
                <button
                  key={row.id}
                  className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-left transition hover:bg-[var(--bg-hover)]"
                  onClick={() => openHistoryReview(row)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="font-semibold">Week of {weekLabel(row)}</div>
                    <Badge variant={row.mood_rating ? 'accent' : 'neutral'}>
                      {row.mood_rating ? `${row.mood_rating} - ${moodLabels[row.mood_rating]}` : 'No rating'}
                    </Badge>
                  </div>
                  <div className="mt-2 line-clamp-2 text-sm text-[var(--text-secondary)]">
                    {row.accomplished || row.next_week_focus || 'No written review yet.'}
                  </div>
                </button>
              ))}
              {!history.history.rows.length ? (
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-sm text-[var(--text-secondary)]">
                  No reviews match this search.
                </div>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : (
        <>
          {mode === 'history' && selected ? (
            <Card className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" icon={ChevronLeft} onClick={() => setSelected(null)}>Back to History</Button>
                {!readOnly ? <Badge variant="accent"><Save size={13} className="mr-1" /> Editable within 7 days</Badge> : null}
              </div>
            </Card>
          ) : null}
          <div className="grid gap-4 xl:grid-cols-[1.25fr_0.85fr]">
            <ReviewEditor
              review={activeReview}
              draft={draft}
              setDraft={setDraft}
              onSaveField={saveField}
              readOnly={readOnly}
            />
            <AutoDataPanel data={activeWeekData} />
          </div>
        </>
      )}
    </PageWrapper>
  );
}
