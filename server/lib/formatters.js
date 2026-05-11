function nowSql() {
  return new Date().toISOString();
}

function monthBounds(month) {
  const valid = /^\d{4}-\d{2}$/.test(month || '');
  const selected = valid ? month : new Date().toISOString().slice(0, 7);
  const [year, rawMonth] = selected.split('-').map(Number);
  const start = `${selected}-01`;
  const next = new Date(Date.UTC(year, rawMonth, 1));
  const endExclusive = next.toISOString().slice(0, 10);
  return { month: selected, start, endExclusive };
}

function normalizeBoolean(value) {
  return value === true || value === 1 || value === '1' ? 1 : 0;
}

module.exports = { monthBounds, normalizeBoolean, nowSql };
