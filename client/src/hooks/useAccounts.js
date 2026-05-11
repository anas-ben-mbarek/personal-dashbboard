import { useEffect } from 'react';
import { useFinanceStore } from '../store/useFinanceStore';

export function useAccounts() {
  const accounts = useFinanceStore((state) => state.accounts);
  const loadAccounts = useFinanceStore((state) => state.loadAccounts);

  useEffect(() => {
    loadAccounts().catch(() => {});
  }, [loadAccounts]);

  return accounts;
}
