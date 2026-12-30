import { ExpenseService, fetchUserExpenses } from '../utils/database';
import { addCalendarDays, expenseDateKey, expensePeriodRange, shiftExpenseDate } from '../utils/expenseDates';
import { supabase } from '../utils/supabaseClient';

jest.mock('../utils/supabaseClient', () => ({ supabase: { from: jest.fn() } }));

describe('expense calendar boundaries', () => {
  it('includes the entire final month and day of a year', () => {
    expect(expensePeriodRange('2025/11/30', 'year')).toEqual({ start: '2025-01-01', end: '2025-12-31' });
    expect(addCalendarDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(expensePeriodRange('2025-11-30', 'month')).toEqual({ start: '2025-11-01', end: '2025-11-30' });
  });

  it('handles India midnight and month navigation without rollover', () => {
    expect(expenseDateKey(new Date('2025-11-30T19:00:00Z'))).toBe('2025-12-01');
    expect(shiftExpenseDate('2025/01/31', 'month', 1)).toBe('2025-02-28');
    expect(shiftExpenseDate('2024/02/29', 'year', 1)).toBe('2025-02-28');
  });
});

describe('paginated expense queries', () => {
  const rows = [
    ...Array.from({ length: 1100 }, (_, id) => ({ id, amount: 1, expense_date: '2025-11-30' })),
    { id: 1100, amount: 25, expense_date: '2025-12-31' },
    { id: 1101, amount: 50, expense_date: '2026-01-01' },
  ];

  beforeEach(() => {
    (supabase.from as jest.Mock).mockImplementation(() => {
      let start = '';
      let end = '';
      const query: any = {
        select: () => query, eq: () => query, order: () => query,
        gte: (_column: string, value: string) => { start = value; return query; },
        lt: (_column: string, value: string) => { end = value; return query; },
        range: (from: number, to: number) => Promise.resolve({
          data: rows.filter((row) => row.expense_date >= start && row.expense_date < end).slice(from, to + 1),
          error: null,
        }),
      };
      return query;
    });
  });

  it('counts every expense in the budget month', async () => {
    expect(await ExpenseService.fetchTotalExpenseForMonth('user', '2025-11-15')).toBe(1100);
  });

  it('returns November and December after more than 1000 yearly rows', async () => {
    const result = await fetchUserExpenses('user', '2025-01-01', '2025-12-31');
    expect(result).toHaveLength(1101);
    expect(result[1100]).toMatchObject({ amount: 25, expense_date: '2025-12-31' });
  });
});
