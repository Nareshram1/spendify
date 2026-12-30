import { calculateNextDueDate, getUpcomingRecurringExpensesForMonth, processRecurringExpenses, shouldCreateExpense } from '../utils/recurringExpenseProcessor';
import { getActiveRecurringExpenses } from '../utils/recurringExpenseDB';
import { RecurringExpense } from '../utils/recurringExpenseTypes';

jest.mock('../utils/recurringExpenseDB', () => ({
  getActiveRecurringExpenses: jest.fn(),
  updateRecurringExpense: jest.fn(),
}));

const recurring = (overrides: Partial<RecurringExpense> = {}): RecurringExpense => ({
  id: 'r1', user_id: 'u1', amount: 10, category_id: 'c1', description: 'Bill',
  recurrence_interval: 'daily', start_date: '2025-01-01',
  next_due_date: '2025-01-01', end_condition: 'never', occurrences_created: 0,
  is_active: true, created_at: '', updated_at: '', ...overrides,
});

it('includes upcoming bills even when the schedule has over 60 overdue occurrences', async () => {
  (getActiveRecurringExpenses as jest.Mock).mockResolvedValue([recurring()]);
  const result = await getUpcomingRecurringExpensesForMonth('u1', new Date('2025-11-27T12:00:00Z'));
  expect(result.items).toHaveLength(3);
  expect(result.totalUpcoming).toBe(30);
  expect(result.items[2].dueDate.slice(0, 10)).toBe('2025-11-30');
});

it('counts overdue occurrences toward the schedule limit', async () => {
  (getActiveRecurringExpenses as jest.Mock).mockResolvedValue([
    recurring({ end_condition: 'after_occurrences', occurrence_count: 10 }),
  ]);
  const result = await getUpcomingRecurringExpensesForMonth('u1', new Date('2025-11-27T12:00:00Z'));
  expect(result.items).toHaveLength(0);
});

it('keeps monthly bills in February and restores the original day in March', () => {
  const bill = recurring({ recurrence_interval: 'monthly', start_date: '2025-01-31' });
  const feb = calculateNextDueDate(new Date('2025-01-31T00:00:00Z'), bill);
  expect(feb.toISOString().slice(0, 10)).toBe('2025-02-28');
  expect(calculateNextDueDate(feb, bill).toISOString().slice(0, 10)).toBe('2025-03-31');
});

it('allows missed bills due before the schedule end date to be processed', () => {
  const bill = recurring({ next_due_date: '2025-11-10', end_condition: 'on_date', end_date: '2025-11-15' });
  expect(shouldCreateExpense(bill, new Date('2025-11-27T12:00:00Z'))).toBe(true);
  expect(shouldCreateExpense({ ...bill, next_due_date: '2025-11-16' }, new Date('2025-11-27T12:00:00Z'))).toBe(false);
});

it('waits for the same recurring processing pass for concurrent callers', async () => {
  (getActiveRecurringExpenses as jest.Mock).mockResolvedValue([]);
  const first = processRecurringExpenses('u2');
  const second = processRecurringExpenses('u2');
  expect(first).toBe(second);
  await first;
});
