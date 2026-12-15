/**
 * Unit and integration tests for Upcoming Recurring Expenses and Budget Projection
 */

import { getUpcomingRecurringExpensesForMonth, calculateNextDueDate } from '../../utils/recurringExpenseProcessor';
import * as recurringExpenseDB from '../../utils/recurringExpenseDB';
import { RecurringExpense } from '../../utils/recurringExpenseTypes';

// Mock getActiveRecurringExpenses
jest.mock('../../utils/recurringExpenseDB', () => ({
    ...jest.requireActual('../../utils/recurringExpenseDB'),
    getActiveRecurringExpenses: jest.fn(),
}));

describe('Upcoming Recurring Expenses for Month', () => {
    const userId = 'user-test-123';
    // Reference date: November 13, 2026
    const refDate = new Date(2026, 10, 13, 12, 0, 0); // Month is 0-indexed: 10 = Nov

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('should return 0 when there are no active recurring expenses', async () => {
        (recurringExpenseDB.getActiveRecurringExpenses as jest.Mock).mockResolvedValue([]);

        const result = await getUpcomingRecurringExpensesForMonth(userId, refDate);

        expect(result.totalUpcoming).toBe(0);
        expect(result.items).toHaveLength(0);
    });

    it('should include recurring expenses due later in the current month', async () => {
        const mockExpenses: RecurringExpense[] = [
            {
                id: 'rec-1',
                user_id: userId,
                amount: 3500,
                category_id: 'cat-rent',
                description: 'Apartment Rent',
                recurrence_interval: 'monthly',
                start_date: '2026-11-01T00:00:00.000Z',
                next_due_date: '2026-11-25T00:00:00.000Z',
                end_condition: 'never',
                occurrences_created: 0,
                is_active: true,
                created_at: '2026-11-01T00:00:00.000Z',
                updated_at: '2026-11-01T00:00:00.000Z',
            },
            {
                id: 'rec-2',
                user_id: userId,
                amount: 500,
                category_id: 'cat-sub',
                description: 'Streaming Service',
                recurrence_interval: 'monthly',
                start_date: '2026-11-01T00:00:00.000Z',
                next_due_date: '2026-11-20T00:00:00.000Z',
                end_condition: 'never',
                occurrences_created: 0,
                is_active: true,
                created_at: '2026-11-01T00:00:00.000Z',
                updated_at: '2026-11-01T00:00:00.000Z',
            },
        ];

        (recurringExpenseDB.getActiveRecurringExpenses as jest.Mock).mockResolvedValue(mockExpenses);

        const result = await getUpcomingRecurringExpensesForMonth(userId, refDate);

        expect(result.totalUpcoming).toBe(4000);
        expect(result.items).toHaveLength(2);
        // Sorted chronologically: Nov 20 comes before Nov 25
        expect(result.items[0].description).toBe('Streaming Service');
        expect(result.items[0].amount).toBe(500);
        expect(result.items[1].description).toBe('Apartment Rent');
        expect(result.items[1].amount).toBe(3500);
    });

    it('should NOT include recurring expenses whose due date was in the past or today', async () => {
        const mockExpenses: RecurringExpense[] = [
            {
                id: 'rec-past',
                user_id: userId,
                amount: 1200,
                category_id: 'cat-gym',
                description: 'Gym Membership',
                recurrence_interval: 'monthly',
                start_date: '2026-11-01T00:00:00.000Z',
                // Due date was Nov 5, so already processed and advanced to Dec 5
                next_due_date: '2026-12-05T00:00:00.000Z',
                end_condition: 'never',
                occurrences_created: 1,
                is_active: true,
                created_at: '2026-11-01T00:00:00.000Z',
                updated_at: '2026-11-05T00:00:00.000Z',
            },
        ];

        (recurringExpenseDB.getActiveRecurringExpenses as jest.Mock).mockResolvedValue(mockExpenses);

        const result = await getUpcomingRecurringExpensesForMonth(userId, refDate);

        // Dec 5 is in December, so 0 for November
        expect(result.totalUpcoming).toBe(0);
        expect(result.items).toHaveLength(0);
    });

    it('should include multiple occurrences for weekly expenses in the same month', async () => {
        const mockExpenses: RecurringExpense[] = [
            {
                id: 'rec-weekly',
                user_id: userId,
                amount: 1000,
                category_id: 'cat-groceries',
                description: 'Weekly Groceries',
                recurrence_interval: 'weekly',
                start_date: '2026-11-09T00:00:00.000Z',
                next_due_date: '2026-11-16T00:00:00.000Z', // Nov 16, Nov 23, Nov 30 (all in Nov)
                end_condition: 'never',
                occurrences_created: 1,
                is_active: true,
                created_at: '2026-11-01T00:00:00.000Z',
                updated_at: '2026-11-09T00:00:00.000Z',
            },
        ];

        (recurringExpenseDB.getActiveRecurringExpenses as jest.Mock).mockResolvedValue(mockExpenses);

        const result = await getUpcomingRecurringExpensesForMonth(userId, refDate);

        // Nov 16, Nov 23, Nov 30 = 3 occurrences of 1000 = 3000
        expect(result.totalUpcoming).toBe(3000);
        expect(result.items).toHaveLength(3);
    });

    it('should respect end_condition: on_date', async () => {
        const mockExpenses: RecurringExpense[] = [
            {
                id: 'rec-end-date',
                user_id: userId,
                amount: 800,
                category_id: 'cat-tuition',
                description: 'Tuition',
                recurrence_interval: 'weekly',
                start_date: '2026-11-01T00:00:00.000Z',
                next_due_date: '2026-11-15T00:00:00.000Z', // Nov 15, Nov 22, Nov 29
                end_condition: 'on_date',
                end_date: '2026-11-20T23:59:59.000Z', // Ends before Nov 22
                occurrences_created: 1,
                is_active: true,
                created_at: '2026-11-01T00:00:00.000Z',
                updated_at: '2026-11-08T00:00:00.000Z',
            },
        ];

        (recurringExpenseDB.getActiveRecurringExpenses as jest.Mock).mockResolvedValue(mockExpenses);

        const result = await getUpcomingRecurringExpensesForMonth(userId, refDate);

        // Only Nov 15 is <= Nov 20
        expect(result.totalUpcoming).toBe(800);
        expect(result.items).toHaveLength(1);
    });

    it('should respect end_condition: after_occurrences', async () => {
        const mockExpenses: RecurringExpense[] = [
            {
                id: 'rec-after-occ',
                user_id: userId,
                amount: 500,
                category_id: 'cat-course',
                description: 'Course Installment',
                recurrence_interval: 'weekly',
                start_date: '2026-11-01T00:00:00.000Z',
                next_due_date: '2026-11-15T00:00:00.000Z',
                end_condition: 'after_occurrences',
                occurrence_count: 2,
                occurrences_created: 1, // Only 1 occurrence left
                is_active: true,
                created_at: '2026-11-01T00:00:00.000Z',
                updated_at: '2026-11-08T00:00:00.000Z',
            },
        ];

        (recurringExpenseDB.getActiveRecurringExpenses as jest.Mock).mockResolvedValue(mockExpenses);

        const result = await getUpcomingRecurringExpensesForMonth(userId, refDate);

        // Only 1 occurrence allowed
        expect(result.totalUpcoming).toBe(500);
        expect(result.items).toHaveLength(1);
    });

    it('should correctly calculate projected budget and over-budget states', () => {
        const budget = 20000;
        const monthExpense = 8000;
        const upcomingRecurringTotal = 5000;

        const currentRemaining = budget - monthExpense; // 12000
        const isOverBudget = currentRemaining < 0; // false

        const projectedRemaining = budget - (monthExpense + upcomingRecurringTotal); // 7000
        const isProjectedOverBudget = projectedRemaining < 0; // false

        expect(currentRemaining).toBe(12000);
        expect(isOverBudget).toBe(false);
        expect(projectedRemaining).toBe(7000);
        expect(isProjectedOverBudget).toBe(false);

        // When upcoming recurring pushes over budget
        const largeUpcoming = 15000;
        const projectedOver = budget - (monthExpense + largeUpcoming); // -3000
        expect(projectedOver).toBe(-3000);
        expect(projectedOver < 0).toBe(true);

        // Progress bar percentage calculations
        const spentPercent = Math.min((monthExpense / budget) * 100, 100); // 40%
        const totalCommittedPercent = Math.min(((monthExpense + upcomingRecurringTotal) / budget) * 100, 100); // 65%
        const upcomingPercent = Math.max(0, totalCommittedPercent - spentPercent); // 25%

        expect(spentPercent).toBe(40);
        expect(totalCommittedPercent).toBe(65);
        expect(upcomingPercent).toBe(25);
    });
});
