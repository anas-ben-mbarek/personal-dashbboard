import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDownUp, Edit3, Plus, Trash2 } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { AmountDisplay } from '../../components/ui/AmountDisplay';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { api } from '../../lib/api';
import { displayDate, todayIso } from '../../lib/formatters';
import { useFinanceStore } from '../../store/useFinanceStore';

const emptyFilters = {
  account: '',
  type: '',
  category: '',
  dateFrom: '',
  dateTo: '',
  sort: 'date',
  order: 'desc',
  page: 1,
  limit: 25
};

const initialForm = {
  amount: '',
  type: 'spending',
  category_id: '',
  account_id: '',
  to_account_id: '',
  date: todayIso(),
  description: '',
  is_recurring: false,
  day_of_month: new Date().getDate()
};

function typeVariant(type) {
  if (type === 'earning') return 'positive';
  if (type === 'spending') return 'negative';
  return 'accent';
}

export function TransactionModal({ open, onClose, onSaved, transaction }) {
  const accounts = useFinanceStore((state) => state.accounts);
  const categories = useFinanceStore((state) => state.categories);
  const loadAccounts = useFinanceStore((state) => state.loadAccounts);
  const loadCategories = useFinanceStore((state) => state.loadCategories);
  const applyBalances = useFinanceStore((state) => state.applyBalances);
  const refreshFinance = useFinanceStore((state) => state.refreshFinance);
  const [form, setForm] = useState(initialForm);
  const [customCategory, setCustomCategory] = useState('');

  useEffect(() => {
    if (!open) return;
    loadAccounts().catch((error) => toast.error(error.message));
    loadCategories().catch((error) => toast.error(error.message));
  }, [open, loadAccounts, loadCategories]);

  useEffect(() => {
    if (!open) return;
    if (transaction) {
      setForm({
        amount: transaction.amount,
        type: transaction.type,
        category_id: transaction.category_id || '',
        account_id: transaction.account_id || '',
        to_account_id: transaction.to_account_id || '',
        date: transaction.date,
        description: transaction.description || '',
        is_recurring: Boolean(transaction.is_recurring),
        day_of_month: new Date(transaction.date).getDate()
      });
    } else {
      setForm({ ...initialForm, account_id: accounts[0]?.id || '' });
    }
  }, [open, transaction, accounts]);

  const filteredCategories = useMemo(
    () => categories.filter((category) => category.type === form.type || category.type === 'both'),
    [categories, form.type]
  );

  useEffect(() => {
    if (form.type === 'transfer') return;
    if (filteredCategories.length && !filteredCategories.some((category) => Number(category.id) === Number(form.category_id))) {
      setForm((current) => ({ ...current, category_id: filteredCategories[0].id }));
    }
  }, [filteredCategories, form.category_id, form.type]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function addCategory() {
    if (!customCategory.trim()) return toast.error('Category name is required');
    try {
      const category = await api.categories.create({ name: customCategory.trim(), type: form.type });
      await loadCategories();
      update('category_id', category.id);
      setCustomCategory('');
      toast.success('Category added');
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!Number(form.amount) || Number(form.amount) <= 0) return toast.error('Amount must be greater than zero');
    if (!form.account_id) return toast.error('Account is required');
    if (form.type === 'transfer' && !form.to_account_id) return toast.error('Destination account is required');
    if (form.type !== 'transfer' && !form.category_id) return toast.error('Category is required');
    if (!form.date) return toast.error('Date is required');

    const body = {
      ...form,
      amount: Number(form.amount),
      account_id: Number(form.account_id),
      to_account_id: form.type === 'transfer' ? Number(form.to_account_id) : null,
      category_id: form.type === 'transfer' ? null : Number(form.category_id),
      day_of_month: Number(form.day_of_month)
    };

    try {
      const result = transaction
        ? await api.transactions.update(transaction.id, body)
        : await api.transactions.create(body);
      applyBalances(result.balances);
      await refreshFinance();
      toast.success(transaction ? 'Transaction updated' : 'Transaction added');
      onSaved?.(result.transaction);
      onClose?.();
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <Modal open={open} title={transaction ? 'Edit Transaction' : 'Add Transaction'} onClose={onClose} width="max-w-2xl">
      <form className="form-grid" onSubmit={submit}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="field">
            <label>Amount</label>
            <input className="input" type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => update('amount', e.target.value)} />
          </div>
          <div className="field">
            <label>Type</label>
            <select className="input" value={form.type} onChange={(e) => update('type', e.target.value)}>
              <option value="earning">Earning</option>
              <option value="spending">Spending</option>
              <option value="transfer">Transfer</option>
            </select>
          </div>
          <div className="field">
            <label>Account</label>
            <select className="input" value={form.account_id} onChange={(e) => update('account_id', e.target.value)}>
              <option value="">Select account</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
          {form.type === 'transfer' ? (
            <div className="field">
              <label>Destination</label>
              <select className="input" value={form.to_account_id} onChange={(e) => update('to_account_id', e.target.value)}>
                <option value="">Select destination</option>
                {accounts
                  .filter((account) => Number(account.id) !== Number(form.account_id))
                  .map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
              </select>
            </div>
          ) : (
            <div className="field">
              <label>Category</label>
              <select className="input" value={form.category_id} onChange={(e) => update('category_id', e.target.value)}>
                <option value="">Select category</option>
                {filteredCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label>Date</label>
            <input className="input" type="date" value={form.date} onChange={(e) => update('date', e.target.value)} />
          </div>
          <div className="field">
            <label>Description</label>
            <input className="input" value={form.description} onChange={(e) => update('description', e.target.value)} />
          </div>
        </div>
        {form.type !== 'transfer' ? (
          <div className="flex gap-2">
            <input className="input" value={customCategory} placeholder="Custom category" onChange={(e) => setCustomCategory(e.target.value)} />
            <Button variant="secondary" onClick={addCategory}>
              Add
            </Button>
          </div>
        ) : null}
        <label className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <input type="checkbox" checked={form.is_recurring} onChange={(e) => update('is_recurring', e.target.checked)} />
          Recurring transaction
        </label>
        {form.is_recurring ? (
          <div className="field max-w-48">
            <label>Day of month</label>
            <input className="input" type="number" min="1" max="31" value={form.day_of_month} onChange={(e) => update('day_of_month', e.target.value)} />
          </div>
        ) : null}
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">{transaction ? 'Save Changes' : 'Add Transaction'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Transactions() {
  const [filters, setFilters] = useState(emptyFilters);
  const [modal, setModal] = useState({ open: false, transaction: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const accounts = useFinanceStore((state) => state.accounts);
  const categories = useFinanceStore((state) => state.categories);
  const transactions = useFinanceStore((state) => state.transactions);
  const loadAccounts = useFinanceStore((state) => state.loadAccounts);
  const loadCategories = useFinanceStore((state) => state.loadCategories);
  const loadTransactions = useFinanceStore((state) => state.loadTransactions);
  const refreshFinance = useFinanceStore((state) => state.refreshFinance);
  const applyBalances = useFinanceStore((state) => state.applyBalances);

  useEffect(() => {
    Promise.all([loadAccounts(), loadCategories(), loadTransactions(filters)]).catch((error) => toast.error(error.message));
  }, [loadAccounts, loadCategories, loadTransactions, filters]);

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value, page: field === 'page' ? value : 1 }));
  }

  async function removeTransaction() {
    try {
      const result = await api.transactions.remove(deleteTarget.id);
      applyBalances(result.balances);
      await refreshFinance({ transactions: filters });
      toast.success('Transaction deleted');
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <PageWrapper
      title="Transactions"
      subtitle="Every entry is retained with soft deletes and recalculated balances."
      action={<Button icon={Plus} onClick={() => setModal({ open: true, transaction: null })}>Add Transaction</Button>}
    >
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-7">
          <select className="input" value={filters.account} onChange={(e) => updateFilter('account', e.target.value)}>
            <option value="">All accounts</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>{account.name}</option>
            ))}
          </select>
          <select className="input" value={filters.type} onChange={(e) => updateFilter('type', e.target.value)}>
            <option value="">All types</option>
            <option value="earning">Earning</option>
            <option value="spending">Spending</option>
            <option value="transfer">Transfer</option>
          </select>
          <select className="input" value={filters.category} onChange={(e) => updateFilter('category', e.target.value)}>
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
          <input className="input" type="date" value={filters.dateFrom} onChange={(e) => updateFilter('dateFrom', e.target.value)} />
          <input className="input" type="date" value={filters.dateTo} onChange={(e) => updateFilter('dateTo', e.target.value)} />
          <select className="input" value={filters.sort} onChange={(e) => updateFilter('sort', e.target.value)}>
            <option value="date">Sort by date</option>
            <option value="amount">Sort by amount</option>
            <option value="category">Sort by category</option>
          </select>
          <Button variant="secondary" icon={ArrowDownUp} onClick={() => updateFilter('order', filters.order === 'desc' ? 'asc' : 'desc')}>
            {filters.order.toUpperCase()}
          </Button>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Account</th>
                <th>Amount</th>
                <th>Type</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {transactions.rows.map((transaction) => (
                <tr key={transaction.id}>
                  <td>{displayDate(transaction.date)}</td>
                  <td>{transaction.description || 'No description'}</td>
                  <td>{transaction.type === 'transfer' ? 'Transfer' : transaction.category_name}</td>
                  <td>{transaction.to_account_name ? `${transaction.account_name} to ${transaction.to_account_name}` : transaction.account_name}</td>
                  <td><AmountDisplay amount={transaction.amount} type={transaction.type} /></td>
                  <td><Badge variant={typeVariant(transaction.type)}>{transaction.type}</Badge></td>
                  <td>
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" icon={Edit3} onClick={() => setModal({ open: true, transaction })} />
                      <Button variant="ghost" icon={Trash2} onClick={() => setDeleteTarget(transaction)} />
                    </div>
                  </td>
                </tr>
              ))}
              {!transactions.rows.length ? (
                <tr>
                  <td colSpan="7" className="text-center">No transactions match the current filters.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between p-4 text-sm text-[var(--text-secondary)]">
          <span>Page {transactions.page} of {transactions.totalPages}</span>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={transactions.page <= 1} onClick={() => updateFilter('page', transactions.page - 1)}>Previous</Button>
            <Button variant="secondary" disabled={transactions.page >= transactions.totalPages} onClick={() => updateFilter('page', transactions.page + 1)}>Next</Button>
          </div>
        </div>
      </Card>
      <TransactionModal open={modal.open} transaction={modal.transaction} onClose={() => setModal({ open: false, transaction: null })} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Transaction"
        message="This transaction will be soft deleted and the affected account balance will be recalculated immediately."
        confirmLabel="Delete"
        onConfirm={removeTransaction}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageWrapper>
  );
}
