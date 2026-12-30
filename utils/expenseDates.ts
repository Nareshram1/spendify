const DAY_MS = 86400000;

export function expenseDateKey(date: Date | string = new Date()): string {
  if (typeof date === 'string') return date.replace(/\//g, '-').slice(0, 10);
  // Expense entry uses the India calendar date.
  return new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

export function addCalendarDays(date: string, days: number): string {
  return new Date(new Date(date + 'T00:00:00.000Z').getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function expensePeriodRange(date: string, period: string): { start: string; end: string } {
  const key = expenseDateKey(date);
  const d = new Date(key + 'T00:00:00.000Z');
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth();
  if (period === 'week') {
    const start = addCalendarDays(key, -d.getUTCDay());
    return { start, end: addCalendarDays(start, 6) };
  }
  if (period === 'month') {
    return {
      start: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
      end: new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10),
    };
  }
  if (period === 'year') return { start: year + '-01-01', end: year + '-12-31' };
  return { start: key, end: key };
}

export function shiftExpenseDate(date: string, period: string, direction: number): string {
  const key = expenseDateKey(date);
  const d = new Date(key + 'T00:00:00.000Z');
  if (period === 'month' || period === 'year') {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + direction * (period === 'year' ? 12 : 1));
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
    return d.toISOString().slice(0, 10);
  }
  return addCalendarDays(key, direction * (period === 'week' ? 7 : 1));
}
