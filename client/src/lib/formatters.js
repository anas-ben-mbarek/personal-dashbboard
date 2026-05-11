import { format, parseISO } from 'date-fns';

const MONEY_LOCALE = 'fr-TN';
const MONEY_CURRENCY = 'TND';

export function currency(value, { sign = false } = {}) {
  const amount = Number(value || 0);
  const absolute = Math.abs(amount);
  const formatted = new Intl.NumberFormat(MONEY_LOCALE, {
    style: 'currency',
    currency: MONEY_CURRENCY,
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  }).format(absolute);
  if (!sign) return amount < 0 ? `-${formatted}` : formatted;
  if (amount > 0) return `+${formatted}`;
  if (amount < 0) return `-${formatted}`;
  return formatted;
}

export function signedTransactionAmount(transaction) {
  if (transaction.type === 'earning') return Number(transaction.amount);
  if (transaction.type === 'spending') return -Number(transaction.amount);
  return -Number(transaction.amount);
}

export function compactCurrency(value) {
  return new Intl.NumberFormat(MONEY_LOCALE, {
    style: 'currency',
    currency: MONEY_CURRENCY,
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(Number(value || 0));
}

export function displayDate(value) {
  if (!value) return 'Not set';
  return format(parseISO(value), 'MMM d, yyyy');
}

export function monthLabel(month) {
  return format(parseISO(`${month}-01`), 'MMMM yyyy');
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}
