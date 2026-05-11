import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { api } from '../../lib/api';
import { currency, displayDate, todayIso } from '../../lib/formatters';
import { useFinanceStore } from '../../store/useFinanceStore';

const goalFormInitial = { name: '', target_amount: '', target_date: '' };
const contributionInitial = { amount: '', note: '', date: todayIso() };

export default function SavingsGoals() {
  const savings = useFinanceStore((state) => state.savings);
  const loadSavings = useFinanceStore((state) => state.loadSavings);
  const [goalModal, setGoalModal] = useState({ open: false, goal: null });
  const [goalForm, setGoalForm] = useState(goalFormInitial);
  const [contribution, setContribution] = useState({ open: false, goal: null });
  const [contributionForm, setContributionForm] = useState(contributionInitial);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showClosed, setShowClosed] = useState(false);

  useEffect(() => {
    loadSavings().catch((error) => toast.error(error.message));
  }, [loadSavings]);

  const active = useMemo(() => savings.filter((goal) => goal.status === 'active'), [savings]);
  const closed = useMemo(() => savings.filter((goal) => goal.status !== 'active'), [savings]);

  function openGoalModal(goal = null) {
    setGoalForm(
      goal
        ? {
            name: goal.name,
            target_amount: goal.target_amount,
            target_date: goal.target_date || ''
          }
        : goalFormInitial
    );
    setGoalModal({ open: true, goal });
  }

  function closeGoalModal() {
    setGoalModal({ open: false, goal: null });
    setGoalForm(goalFormInitial);
  }

  async function saveGoal(event) {
    event.preventDefault();
    if (!goalForm.name.trim()) return toast.error('Goal name is required');
    if (!Number(goalForm.target_amount) || Number(goalForm.target_amount) <= 0) return toast.error('Target amount must be greater than zero');
    const body = {
      name: goalForm.name.trim(),
      target_amount: Number(goalForm.target_amount),
      target_date: goalForm.target_date || null
    };
    try {
      if (goalModal.goal) {
        await api.savings.update(goalModal.goal.id, body);
      } else {
        await api.savings.create(body);
      }
      await loadSavings();
      closeGoalModal();
      toast.success(goalModal.goal ? 'Goal updated' : 'Goal added');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function addContribution(event) {
    event.preventDefault();
    if (!Number(contributionForm.amount) || Number(contributionForm.amount) <= 0) return toast.error('Contribution must be greater than zero');
    if (!contributionForm.date) return toast.error('Contribution date is required');
    try {
      await api.savings.contribute(contribution.goal.id, {
        amount: Number(contributionForm.amount),
        note: contributionForm.note,
        date: contributionForm.date
      });
      await loadSavings();
      setContribution({ open: false, goal: null });
      setContributionForm(contributionInitial);
      toast.success('Contribution added');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function deleteGoal() {
    try {
      await api.savings.archive(deleteTarget.id);
      await loadSavings();
      setDeleteTarget(null);
      toast.success('Goal deleted');
    } catch (error) {
      toast.error(error.message);
    }
  }

  function GoalCard({ goal }) {
    const completed = goal.status === 'completed';
    return (
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold">{goal.name}</h2>
              {completed ? <Badge variant="positive">Completed</Badge> : goal.status === 'archived' ? <Badge>Archived</Badge> : null}
            </div>
            <div className="mt-1 text-sm text-[var(--text-secondary)]">
              {currency(goal.current_amount)} saved of {currency(goal.target_amount)}
            </div>
          </div>
          {goal.status === 'active' ? (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setContribution({ open: true, goal })}>Add Contribution</Button>
              <Button variant="secondary" icon={Edit3} onClick={() => openGoalModal(goal)}>Edit</Button>
              <Button variant="danger" icon={Trash2} onClick={() => setDeleteTarget(goal)}>Delete</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button variant="secondary" icon={Edit3} onClick={() => openGoalModal(goal)}>Edit</Button>
              <Button variant="danger" icon={Trash2} onClick={() => setDeleteTarget(goal)}>Delete</Button>
            </div>
          )}
        </div>
        <div className="mt-5 grid gap-2">
          <ProgressBar value={goal.progress_percent} state={completed ? 'positive' : 'neutral'} />
          <div className="flex justify-between text-xs text-[var(--text-muted)]">
            <span className="mono-number">{goal.progress_percent.toFixed(1)}%</span>
            <span>Estimated completion: {displayDate(goal.estimated_completion)}</span>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <PageWrapper
      title="Savings Goals"
      subtitle="Contributions recalculate current progress and completion status."
      action={<Button icon={Plus} onClick={() => openGoalModal()}>Add Goal</Button>}
    >
      <div className="grid gap-4 md:grid-cols-2">
        {active.map((goal) => <GoalCard key={goal.id} goal={goal} />)}
        {!active.length ? <Card className="p-8 text-sm text-[var(--text-secondary)]">No active savings goals.</Card> : null}
      </div>
      <Card className="p-5">
        <button className="flex w-full items-center justify-between text-left font-semibold" onClick={() => setShowClosed((value) => !value)}>
          <span>Archived and Completed Goals</span>
          <span className="text-sm text-[var(--text-muted)]">{closed.length}</span>
        </button>
        {showClosed ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {closed.map((goal) => <GoalCard key={goal.id} goal={goal} />)}
            {!closed.length ? <div className="text-sm text-[var(--text-secondary)]">No closed goals.</div> : null}
          </div>
        ) : null}
      </Card>
      <Modal open={goalModal.open} title={goalModal.goal ? 'Edit Goal' : 'Add Goal'} onClose={closeGoalModal}>
        <form className="form-grid" onSubmit={saveGoal}>
          <div className="field">
            <label>Name</label>
            <input className="input" value={goalForm.name} onChange={(event) => setGoalForm({ ...goalForm, name: event.target.value })} />
          </div>
          <div className="field">
            <label>Target Amount</label>
            <input className="input" type="number" min="0.01" step="0.01" value={goalForm.target_amount} onChange={(event) => setGoalForm({ ...goalForm, target_amount: event.target.value })} />
          </div>
          <div className="field">
            <label>Target Date</label>
            <input className="input" type="date" value={goalForm.target_date} onChange={(event) => setGoalForm({ ...goalForm, target_date: event.target.value })} />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={closeGoalModal}>Cancel</Button>
            <Button type="submit">{goalModal.goal ? 'Save Changes' : 'Create Goal'}</Button>
          </div>
        </form>
      </Modal>
      <Modal open={contribution.open} title="Add Contribution" onClose={() => setContribution({ open: false, goal: null })}>
        <form className="form-grid" onSubmit={addContribution}>
          <div className="field">
            <label>Amount</label>
            <input className="input" type="number" min="0.01" step="0.01" value={contributionForm.amount} onChange={(event) => setContributionForm({ ...contributionForm, amount: event.target.value })} />
          </div>
          <div className="field">
            <label>Date</label>
            <input className="input" type="date" value={contributionForm.date} onChange={(event) => setContributionForm({ ...contributionForm, date: event.target.value })} />
          </div>
          <div className="field">
            <label>Note</label>
            <input className="input" value={contributionForm.note} onChange={(event) => setContributionForm({ ...contributionForm, note: event.target.value })} />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setContribution({ open: false, goal: null })}>Cancel</Button>
            <Button type="submit">Add Contribution</Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Goal"
        message="This goal will be removed from the savings list. Contribution history remains in the local database as a soft delete."
        confirmLabel="Delete"
        onConfirm={deleteGoal}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageWrapper>
  );
}
