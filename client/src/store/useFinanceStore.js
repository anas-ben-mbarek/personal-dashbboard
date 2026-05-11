import { create } from 'zustand';
import { api } from '../lib/api';
import { currentMonth } from '../lib/formatters';

export const useFinanceStore = create((set, get) => ({
  accounts: [],
  categories: [],
  transactions: { rows: [], page: 1, limit: 25, total: 0, totalPages: 1 },
  savings: [],
  summary: { earned: 0, spent: 0, net: 0, byCategory: [] },
  daily: [],
  loading: false,
  month: currentMonth(),
  setMonth: (month) => set({ month }),
  loadAccounts: async () => {
    const accounts = await api.accounts.list();
    set({ accounts });
    return accounts;
  },
  loadCategories: async (params) => {
    const categories = await api.categories.list(params);
    set({ categories });
    return categories;
  },
  loadTransactions: async (params = {}) => {
    const transactions = await api.transactions.list(params);
    set({ transactions });
    return transactions;
  },
  loadSavings: async () => {
    const savings = await api.savings.list();
    set({ savings });
    return savings;
  },
  loadSummary: async (month = get().month) => {
    const [summary, daily] = await Promise.all([
      api.transactions.summary(month),
      api.transactions.daily(month)
    ]);
    set({ summary, daily });
    return { summary, daily };
  },
  refreshFinance: async (params = {}) => {
      set({ loading: true });
    try {
      const month = params.month || get().month;
      const [accounts, categories, transactions, savings, summary, daily] = await Promise.all([
        api.accounts.list(),
        api.categories.list(),
        api.transactions.list({ page: 1, limit: 25, ...params.transactions }),
        api.savings.list(),
        api.transactions.summary(month),
        api.transactions.daily(month)
      ]);
      set({ accounts, categories, transactions, savings, summary, daily, loading: false });
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },
  applyBalances: (balances) => {
    if (!balances?.length) return;
    set((state) => ({
      accounts: state.accounts.map((account) => {
        const match = balances.find((item) => Number(item.account_id) === Number(account.id));
        return match ? { ...account, balance: match.balance } : account;
      })
    }));
  }
}));
