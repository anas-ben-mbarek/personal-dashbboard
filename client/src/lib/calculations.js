export function progressPercent(current, target) {
  const amount = Number(target || 0);
  if (amount <= 0) return 0;
  return Math.min((Number(current || 0) / amount) * 100, 100);
}

export function addMonths(month, delta) {
  const date = new Date(`${month}-01T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}
