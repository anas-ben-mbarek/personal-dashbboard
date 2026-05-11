import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { AmountDisplay } from '../../components/ui/AmountDisplay';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { StatCard } from '../../components/ui/StatCard';
import { BarChart } from '../../components/charts/BarChart';
import { api } from '../../lib/api';
import { addMonths } from '../../lib/calculations';
import { currency, displayDate, monthLabel } from '../../lib/formatters';
import { useFinanceStore } from '../../store/useFinanceStore';

export default function MonthlyReports() {
  const reportRef = useRef(null);
  const month = useFinanceStore((state) => state.month);
  const setMonth = useFinanceStore((state) => state.setMonth);
  const summary = useFinanceStore((state) => state.summary);
  const daily = useFinanceStore((state) => state.daily);
  const loadSummary = useFinanceStore((state) => state.loadSummary);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);

  useEffect(() => {
    async function load() {
      try {
        const [, expenseData, balanceData] = await Promise.all([
          loadSummary(month),
          api.transactions.list({ type: 'spending', sort: 'amount', order: 'desc', page: 1, limit: 5, dateFrom: `${month}-01`, dateTo: `${month}-31` }),
          api.accounts.monthlyBalances(month)
        ]);
        setExpenses(expenseData.rows);
        setBalances(balanceData);
      } catch (error) {
        toast.error(error.message);
      }
    }
    load();
  }, [month, loadSummary]);

  async function exportPdf() {
    if (!reportRef.current) return;
    const backgroundColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-base').trim();
    const canvas = await html2canvas(reportRef.current, { backgroundColor, scale: 2 });
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgData = canvas.toDataURL('image/png');
    const width = pdf.internal.pageSize.getWidth();
    const height = (canvas.height * width) / canvas.width;
    pdf.addImage(imgData, 'PNG', 0, 0, width, height);
    pdf.save(`finance-report-${month}.pdf`);
  }

  return (
    <PageWrapper
      title="Monthly Reports"
      subtitle="Month-level finance reporting calculated from account and transaction APIs."
      action={<Button icon={Download} onClick={exportPdf}>Export PDF</Button>}
    >
      <div className="toolbar">
        <div className="flex items-center gap-2">
          <Button variant="secondary" icon={ChevronLeft} onClick={() => setMonth(addMonths(month, -1))} />
          <div className="mono-number min-w-44 text-center text-lg font-semibold">{monthLabel(month)}</div>
          <Button variant="secondary" icon={ChevronRight} onClick={() => setMonth(addMonths(month, 1))} />
        </div>
      </div>
      <div ref={reportRef} className="grid gap-5">
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard label="Earned" value={summary.earned} tone="positive" />
          <StatCard label="Spent" value={summary.spent} tone="negative" />
          <StatCard label="Net" value={summary.net} tone={summary.net < 0 ? 'negative' : 'positive'} />
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-semibold">Spending by Category</h2>
            <div className="mt-4 grid gap-3">
              {summary.byCategory.map((category) => {
                const percent = summary.spent ? (category.amount / summary.spent) * 100 : 0;
                return (
                  <div key={category.category_id} className="grid gap-2">
                    <div className="flex justify-between gap-3 text-sm">
                      <span>{category.name}</span>
                      <span className="mono-number">{currency(category.amount)} · {percent.toFixed(1)}%</span>
                    </div>
                    <ProgressBar value={percent} />
                  </div>
                );
              })}
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="font-semibold">Day-by-Day Spending</h2>
            <BarChart data={daily} />
          </Card>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="overflow-hidden">
            <div className="border-b border-[var(--border)] p-5"><h2 className="font-semibold">Top 5 Expenses</h2></div>
            <div className="table-wrap">
              <table className="data-table">
                <tbody>
                  {expenses.map((transaction) => (
                    <tr key={transaction.id}>
                      <td>{displayDate(transaction.date)}</td>
                      <td>{transaction.description || transaction.category_name}</td>
                      <td><AmountDisplay amount={transaction.amount} type="spending" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card className="overflow-hidden">
            <div className="border-b border-[var(--border)] p-5"><h2 className="font-semibold">Account Balances</h2></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Account</th><th>Start of Month</th><th>End of Month</th></tr>
                </thead>
                <tbody>
                  {balances.map((account) => (
                    <tr key={account.id}>
                      <td>{account.name}</td>
                      <td>{currency(account.start_balance)}</td>
                      <td>{currency(account.end_balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </PageWrapper>
  );
}
