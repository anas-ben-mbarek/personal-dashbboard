import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import CountUp from 'react-countup';
import { Plus } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { AmountDisplay } from '../../components/ui/AmountDisplay';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { StatCard } from '../../components/ui/StatCard';
import { BarChart } from '../../components/charts/BarChart';
import { DonutChart } from '../../components/charts/DonutChart';
import { TransactionModal } from './Transactions';
import { currency, displayDate } from '../../lib/formatters';
import { useFinanceStore } from '../../store/useFinanceStore';

export default function FinanceDashboard() {
  const refreshFinance = useFinanceStore((state) => state.refreshFinance);
  const accounts = useFinanceStore((state) => state.accounts);
  const summary = useFinanceStore((state) => state.summary);
  const daily = useFinanceStore((state) => state.daily);
  const savings = useFinanceStore((state) => state.savings);
  const transactions = useFinanceStore((state) => state.transactions);
  const [quickOpen, setQuickOpen] = useState(false);

  useEffect(() => {
    refreshFinance().catch((error) => toast.error(error.message));
  }, [refreshFinance]);

  const netWorth = useMemo(() => accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0), [accounts]);
  const activeGoals = savings.filter((goal) => goal.status === 'active');

  return (
    <PageWrapper title="Finance" subtitle="Live account balances, spending movement, and savings goals.">
      <Card className="p-6">
        <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">Net Worth</div>
        <div className={`mono-number mt-2 text-5xl font-semibold ${netWorth < 0 ? 'text-[var(--negative)]' : 'text-[var(--text-primary)]'}`}>
          <CountUp end={netWorth} duration={0.9} decimals={2} formattingFn={(value) => currency(value)} />
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Earned This Month" value={summary.earned} tone="positive" />
        <StatCard label="Spent This Month" value={summary.spent} tone="negative" />
        <StatCard label="Net This Month" value={summary.net} tone={summary.net < 0 ? 'negative' : 'positive'} />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-1">
          <h2 className="font-semibold">Accounts</h2>
          <div className="mt-4 grid gap-3">
            {accounts.map((account) => (
              <div key={account.id} className={`rounded-[var(--radius-sm)] border p-3 ${account.balance < 0 ? 'border-[var(--negative)]' : 'border-[var(--border)]'}`}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">{account.name}</div>
                    <div className="text-xs text-[var(--text-muted)]">{account.type}</div>
                  </div>
                  <div className={`mono-number font-semibold ${account.balance < 0 ? 'text-[var(--negative)]' : ''}`}>{currency(account.balance)}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Spending by Category</h2>
          <DonutChart data={summary.byCategory} />
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">Daily Spending</h2>
          <BarChart data={daily} />
        </Card>
      </div>
      <div className="grid gap-4">
        <Card className="p-5">
          <h2 className="font-semibold">Savings Goals</h2>
          <div className="mt-4 grid gap-4">
            {activeGoals.map((goal) => (
              <div key={goal.id} className="grid gap-2">
                <div className="flex justify-between gap-3 text-sm">
                  <span>{goal.name}</span>
                  <span className="mono-number text-[var(--text-secondary)]">{goal.progress_percent.toFixed(1)}%</span>
                </div>
                <ProgressBar value={goal.progress_percent} state="positive" />
              </div>
            ))}
            {!activeGoals.length ? <div className="text-sm text-[var(--text-secondary)]">No active savings goals.</div> : null}
          </div>
        </Card>
      </div>
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--border)] p-5">
          <h2 className="font-semibold">Last 10 Transactions</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <tbody>
              {transactions.rows.slice(0, 10).map((transaction) => (
                <tr key={transaction.id}>
                  <td>{displayDate(transaction.date)}</td>
                  <td>{transaction.description || transaction.category_name || 'Transfer'}</td>
                  <td><Badge>{transaction.account_name}</Badge></td>
                  <td className="text-right"><AmountDisplay amount={transaction.amount} type={transaction.type} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Button className="fixed bottom-6 right-6 z-20 shadow-[var(--shadow-elevated)]" icon={Plus} onClick={() => setQuickOpen(true)}>
        Quick Add Transaction
      </Button>
      <TransactionModal open={quickOpen} onClose={() => setQuickOpen(false)} onSaved={() => setQuickOpen(false)} />
    </PageWrapper>
  );
}
