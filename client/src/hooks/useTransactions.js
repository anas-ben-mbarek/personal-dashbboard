import { useEffect } from 'react';
import { useFinanceStore } from '../store/useFinanceStore';

export function useTransactions(params) {
  const transactions = useFinanceStore((state) => state.transactions);
  const loadTransactions = useFinanceStore((state) => state.loadTransactions);

  useEffect(() => {
    loadTransactions(params).catch(() => {});
  }, [loadTransactions, JSON.stringify(params)]);

  return transactions;
}
