import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Banknote, Bitcoin, Landmark, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { StatCard } from '../../components/ui/StatCard';
import { api } from '../../lib/api';
import { currency } from '../../lib/formatters';
import { useFinanceStore } from '../../store/useFinanceStore';

const accountTypes = ['Checking', 'Savings', 'Cash', 'Crypto', 'Other'];
const icons = { Checking: Landmark, Savings: Banknote, Cash: Wallet, Crypto: Bitcoin, Other: Wallet };

const initialForm = { name: '', type: 'Checking', initial_balance: 0 };

export default function BankAccounts() {
  const accounts = useFinanceStore((state) => state.accounts);
  const loadAccounts = useFinanceStore((state) => state.loadAccounts);
  const refreshFinance = useFinanceStore((state) => state.refreshFinance);
  const [modal, setModal] = useState({ open: false, account: null });
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [form, setForm] = useState(initialForm);

  useEffect(() => {
    loadAccounts().catch((error) => toast.error(error.message));
  }, [loadAccounts]);

  useEffect(() => {
    if (!modal.open) return;
    setForm(
      modal.account
        ? { name: modal.account.name, type: modal.account.type, initial_balance: modal.account.initial_balance }
        : initialForm
    );
  }, [modal]);

  const netWorth = useMemo(() => accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0), [accounts]);

  async function submit(event) {
    event.preventDefault();
    if (!form.name.trim()) return toast.error('Account name is required');
    if (!accountTypes.includes(form.type)) return toast.error('Account type is required');
    if (!Number.isFinite(Number(form.initial_balance))) return toast.error('Initial balance must be a number');

    try {
      if (modal.account) {
        await api.accounts.update(modal.account.id, { name: form.name.trim(), type: form.type });
        toast.success('Account updated');
      } else {
        await api.accounts.create({
          name: form.name.trim(),
          type: form.type,
          initial_balance: Number(form.initial_balance)
        });
        toast.success('Account added');
      }
      await refreshFinance();
      setModal({ open: false, account: null });
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function archiveAccount() {
    try {
      await api.accounts.archive(archiveTarget.id);
      await refreshFinance();
      toast.success('Account archived');
      setArchiveTarget(null);
    } catch (error) {
      toast.error(error.message);
      setArchiveTarget(null);
    }
  }

  return (
    <PageWrapper
      title="Bank Accounts"
      subtitle="Balances are recalculated from transaction history on every request."
      action={<Button icon={Plus} onClick={() => setModal({ open: true, account: null })}>Add Account</Button>}
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <StatCard label="Total Net Worth" value={netWorth} tone={netWorth < 0 ? 'negative' : 'accent'} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((account) => {
          const Icon = icons[account.type] || Wallet;
          const negative = Number(account.balance) < 0;
          return (
            <Card key={account.id} danger={negative} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-[var(--radius-sm)] bg-[var(--accent-muted)] text-[var(--accent)]">
                    <Icon size={20} />
                  </div>
                  <div>
                    <h2 className="font-semibold">{account.name}</h2>
                    <Badge>{account.type}</Badge>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" icon={Pencil} onClick={() => setModal({ open: true, account })} />
                  <Button variant="ghost" icon={Trash2} onClick={() => setArchiveTarget(account)} />
                </div>
              </div>
              <div className={`mono-number mt-6 text-3xl font-semibold ${negative ? 'text-[var(--negative)]' : 'text-[var(--text-primary)]'}`}>
                {currency(account.balance)}
              </div>
              <div className="mt-2 text-xs text-[var(--text-muted)]">Initial balance locked at {currency(account.initial_balance)}</div>
            </Card>
          );
        })}
        {!accounts.length ? (
          <Card className="p-8 text-sm text-[var(--text-secondary)]">No accounts yet.</Card>
        ) : null}
      </div>
      <Modal open={modal.open} title={modal.account ? 'Edit Account' : 'Add Account'} onClose={() => setModal({ open: false, account: null })}>
        <form className="form-grid" onSubmit={submit}>
          <div className="field">
            <label>Name</label>
            <input className="input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </div>
          <div className="field">
            <label>Type</label>
            <select className="input" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
              {accountTypes.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Initial Balance</label>
            <input
              className="input"
              type="number"
              step="0.01"
              disabled={Boolean(modal.account)}
              value={form.initial_balance}
              onChange={(event) => setForm({ ...form, initial_balance: event.target.value })}
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setModal({ open: false, account: null })}>Cancel</Button>
            <Button type="submit">{modal.account ? 'Save Changes' : 'Create Account'}</Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Account"
        message="Accounts can only be archived when they have zero transactions. The API will reject this action if any history exists."
        confirmLabel="Archive"
        onConfirm={archiveAccount}
        onCancel={() => setArchiveTarget(null)}
      />
    </PageWrapper>
  );
}
