/**
 * Recurring Expense Processor
 * Core logic for calculating due dates and creating expenses from recurring templates
 */

import { RecurringExpense, ProcessingResult, UpcomingRecurringItem, UpcomingRecurringSummary } from './recurringExpenseTypes';
import { getActiveRecurringExpenses, updateRecurringExpense } from './recurringExpenseDB';
import { ExpenseService } from './database';
import { expenseDateKey, expensePeriodRange } from './expenseDates';

/**
 * Per-user processing lock — prevents double-firing when both index.tsx and
 * automation/index.tsx call processRecurringExpenses concurrently on startup.
 */
const _processingJobs = new Map<string, Promise<ProcessingResult>>();

/**
 * Calculate the next due date for a recurring expense
 */
export const calculateNextDueDate = (
    lastDate: Date,
    expense: RecurringExpense
): Date => {
    const nextDate = new Date(lastDate);

    const addDays = (days: number) => nextDate.setUTCDate(nextDate.getUTCDate() + days);
    const addMonths = (months: number) => {
        const anchorDay = Number(expenseDateKey(expense.start_date).slice(8, 10));
        nextDate.setUTCDate(1);
        nextDate.setUTCMonth(nextDate.getUTCMonth() + months);
        const lastDay = new Date(Date.UTC(nextDate.getUTCFullYear(), nextDate.getUTCMonth() + 1, 0)).getUTCDate();
        nextDate.setUTCDate(Math.min(anchorDay, lastDay));
    };

    switch (expense.recurrence_interval) {
        case 'daily':
            addDays(1);
            break;

        case 'weekly':
            addDays(7);
            break;

        case 'monthly':
            addMonths(1);
            break;

        case 'yearly':
            addMonths(12);
            break;

        case 'custom':
            if (expense.custom_interval_value && expense.custom_interval_unit) {
                const value = expense.custom_interval_value;
                switch (expense.custom_interval_unit) {
                    case 'days':
                        addDays(value);
                        break;
                    case 'weeks':
                        addDays(value * 7);
                        break;
                    case 'months':
                        addMonths(value);
                        break;
                    case 'years':
                        addMonths(value * 12);
                        break;
                }
            }
            break;
    }

    return nextDate;
};

/**
 * Check if a recurring expense should create a new expense.
 * Works against a *local* copy of the expense (no DB calls).
 */
export const shouldCreateExpense = (
    expense: RecurringExpense,
    currentDate: Date = new Date()
): boolean => {
    if (!expense.is_active) return false;

    if (expense.end_condition === 'after_occurrences' && expense.occurrence_count) {
        if (expense.occurrences_created >= expense.occurrence_count) return false;
    }

    const due = expenseDateKey(expense.next_due_date || expense.start_date);
    if (expense.end_condition === 'on_date' && expense.end_date && due > expenseDateKey(expense.end_date)) {
        return false;
    }
    return due <= expenseDateKey(currentDate);
};

/**
 * Process all recurring expenses for a user.
 *
 * Key design decisions to prevent doubling:
 *   1. We fetch the full list ONCE at the start.
 *   2. All state mutations (next_due_date, occurrences_created) are tracked
 *      locally in a mutable copy — no mid-loop re-fetches that could race.
 *   3. A simple in-memory lock prevents two concurrent calls for the same user
 *      (e.g. from index.tsx startup AND automation/index.tsx loadData).
 *   4. Each expense is only created for dates strictly in the past or today;
 *      future dates are skipped immediately.
 */
const processRecurringExpensesInternal = async (
    userId: string
): Promise<ProcessingResult> => {
    const result: ProcessingResult = {
        success: true,
        expensesCreated: 0,
        errors: [],
    };

    try {
        const recurringExpenses = await getActiveRecurringExpenses(userId);
        const currentDate = new Date();

        for (const originalExpense of recurringExpenses) {
            // Work on a mutable local copy so we can track incremental state
            // without hitting the database on every iteration.
            let expense: RecurringExpense = { ...originalExpense };

            try {
                // ── Safety: next_due_date must never be before start_date ──────────────
                // This handles: (a) user edits start_date but old next_due_date lingers,
                // (b) Supabase sync returning stale data, (c) any other corruption.
                const startDateMs = new Date(expense.start_date).getTime();
                const dueDateMs = expense.next_due_date
                    ? new Date(expense.next_due_date).getTime()
                    : startDateMs;

                if (dueDateMs < startDateMs) {
                    console.warn(
                        `[Recurring] next_due_date (${expense.next_due_date}) is before start_date ` +
                        `(${expense.start_date}) for ID ${expense.id}. Resetting to start_date.`
                    );
                    expense = {
                        ...expense,
                        next_due_date: expense.start_date,
                        occurrences_created: 0,
                        last_created_date: undefined,
                    };
                    // Persist fix immediately so future runs are also clean
                    await updateRecurringExpense(userId, expense.id, {
                        next_due_date: expense.start_date,
                        occurrences_created: 0,
                        last_created_date: undefined,
                    });
                }

                // ── Guard: skip if category_id is empty (would fail DB insert) ─────────
                if (!expense.category_id) {
                    console.warn(`[Recurring] Skipping ID ${expense.id}: empty category_id`);
                    result.errors.push(`Skipped recurring ID ${expense.id}: no category set`);
                    continue;
                }
                const maxIterations = 60;
                let iterations = 0;
                while (shouldCreateExpense(expense, currentDate) && iterations < maxIterations) {
                    iterations++;

                    // Determine the date for this expense instance
                    const expenseDateObj = expense.next_due_date
                        ? new Date(expense.next_due_date)
                        : new Date(expense.start_date);
                    const nextDueDate = calculateNextDueDate(expenseDateObj, expense);
                    if (!Number.isFinite(nextDueDate.getTime()) || nextDueDate <= expenseDateObj) {
                        result.errors.push(`Invalid recurrence interval for recurring ID: ${expense.id}`);
                        break;
                    }

                    // Create the actual expense record
                    const created = await ExpenseService.createExpense({
                        user_id: expense.user_id,
                        amount: expense.amount,
                        category_id: expense.category_id,
                        expense_method: 'upi',
                        expense_date: expenseDateObj.toISOString(),
                        description: expense.description?.trim() || undefined,
                    });

                    if (!created) {
                        result.errors.push(`Failed to create expense for recurring ID: ${expense.id}`);
                        break;
                    }

                    result.expensesCreated++;

                    // Advance the local copy's state
                    const newOccurrencesCreated = expense.occurrences_created + 1;

                    expense = {
                        ...expense,
                        occurrences_created: newOccurrencesCreated,
                        last_created_date: expenseDateObj.toISOString(),
                        next_due_date: nextDueDate.toISOString(),
                    };

                    // Deactivate locally if limit reached
                    if (
                        expense.end_condition === 'after_occurrences' &&
                        expense.occurrence_count &&
                        newOccurrencesCreated >= expense.occurrence_count
                    ) {
                        expense = { ...expense, is_active: false };
                    }
                }

                if (iterations === maxIterations && shouldCreateExpense(expense, currentDate)) {
                    result.errors.push(`Processing limit reached for recurring ID: ${expense.id}`);
                }

                // Persist the final local state to DB in a single write
                // (only if anything actually changed)
                if (expense.occurrences_created !== originalExpense.occurrences_created) {
                    await updateRecurringExpense(userId, expense.id, {
                        occurrences_created: expense.occurrences_created,
                        last_created_date: expense.last_created_date,
                        next_due_date: expense.next_due_date,
                        is_active: expense.is_active,
                    });
                }

            } catch (error) {
                const msg = error instanceof Error ? error.message : 'Unknown error';
                result.errors.push(`Error processing recurring ID ${expense.id}: ${msg}`);
            }
        }

        if (result.errors.length > 0) {
            result.success = false;
        }

        console.log('[Recurring] Processing complete:', result);
        return result;

    } catch (error) {
        console.error('[Recurring] Fatal error in processRecurringExpenses:', error);
        return {
            success: false,
            expensesCreated: 0,
            errors: [error instanceof Error ? error.message : 'Unknown error'],
        };
    }
};

// Concurrent callers wait for the same processing pass before reading totals.
export const processRecurringExpenses = (userId: string): Promise<ProcessingResult> => {
    const existing = _processingJobs.get(userId);
    if (existing) return existing;
    const job = processRecurringExpensesInternal(userId).finally(() => {
        _processingJobs.delete(userId);
    });
    _processingJobs.set(userId, job);
    return job;
};

/**
 * Get a human-readable description of the recurrence pattern
 */
export const getRecurrenceDescription = (expense: RecurringExpense): string => {
    let description = '';

    switch (expense.recurrence_interval) {
        case 'daily':
            description = 'Every day';
            break;
        case 'weekly':
            description = 'Every week';
            break;
        case 'monthly':
            description = 'Every month';
            break;
        case 'yearly':
            description = 'Every year';
            break;
        case 'custom':
            if (expense.custom_interval_value && expense.custom_interval_unit) {
                const value = expense.custom_interval_value;
                const unit = expense.custom_interval_unit;
                description = `Every ${value} ${unit}`;
            }
            break;
    }

    if (expense.end_condition === 'on_date' && expense.end_date) {
        const endDate = new Date(expense.end_date);
        description += ` until ${endDate.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        })}`;
    } else if (expense.end_condition === 'after_occurrences' && expense.occurrence_count) {
        const remaining = expense.occurrence_count - expense.occurrences_created;
        description += ` (${remaining} remaining)`;
    }

    return description;
};

/**
 * Get the next due date as a formatted string
 */
export const getNextDueDateString = (expense: RecurringExpense): string => {
    if (!expense.next_due_date) {
        return 'Not scheduled';
    }

    const dueDate = new Date(expense.next_due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dueDateStart = new Date(dueDate);
    dueDateStart.setHours(0, 0, 0, 0);

    const diffTime = dueDateStart.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
        return 'Overdue';
    } else if (diffDays === 0) {
        return 'Today';
    } else if (diffDays === 1) {
        return 'Tomorrow';
    } else if (diffDays <= 7) {
        return `In ${diffDays} days`;
    } else {
        return dueDate.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    }
};

/**
 * Calculates upcoming recurring expenses for a given month that have NOT been logged/created yet.
 * 
 * @param userId - The user's ID
 * @param referenceDate - The reference date (defaults to current date). Used to determine the target month and identify occurrences strictly in the future.
 * @returns Summary containing total upcoming amount and list of individual upcoming items.
 */
export const getUpcomingRecurringExpensesForMonth = async (
    userId: string,
    referenceDate: Date = new Date()
): Promise<UpcomingRecurringSummary> => {
    try {
        const recurringExpenses = await getActiveRecurringExpenses(userId);
        const items: UpcomingRecurringItem[] = [];

        // Upcoming bills start after today and end on the final day of this month.
        const today = expenseDateKey(referenceDate);
        const endOfMonth = expensePeriodRange(today, 'month').end;

        for (const expense of recurringExpenses) {
            if (!expense.is_active) continue;

            let nextDate = new Date(expenseDateKey(expense.next_due_date || expense.start_date) + 'T00:00:00.000Z');

            let occurrencesCount = expense.occurrences_created || 0;
            const maxOccurrences = expense.occurrence_count;
            const endDate = expense.end_date ? expenseDateKey(expense.end_date) : null;

            while (Number.isFinite(nextDate.getTime()) && nextDate.toISOString().slice(0, 10) <= endOfMonth) {
                const dueDay = nextDate.toISOString().slice(0, 10);

                // Check end condition
                if (expense.end_condition === 'on_date' && endDate && dueDay > endDate) {
                    break;
                }
                if (
                    expense.end_condition === 'after_occurrences' &&
                    maxOccurrences !== undefined &&
                    occurrencesCount >= maxOccurrences
                ) {
                    break;
                }

                // If this occurrence is strictly in the future (after today) and within this month
                if (dueDay > today) {
                    items.push({
                        id: expense.id,
                        description: expense.description || 'Recurring Expense',
                        amount: expense.amount,
                        category_id: expense.category_id,
                        dueDate: nextDate.toISOString(),
                    });
                }
                occurrencesCount++;

                // Advance to next due date
                const following = calculateNextDueDate(nextDate, expense);
                if (following.getTime() <= nextDate.getTime()) break;
                nextDate = following;
            }
        }

        const totalUpcoming = items.reduce((sum, item) => sum + item.amount, 0);

        return {
            totalUpcoming,
            items: items.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
        };
    } catch (error) {
        console.error('Error calculating upcoming recurring expenses for month:', error);
        return { totalUpcoming: 0, items: [] };
    }
};

