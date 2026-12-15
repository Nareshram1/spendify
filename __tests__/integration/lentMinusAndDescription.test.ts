/**
 * Unit and integration tests for:
 * 1. Lending / Borrowing: minus / deduction and last updated timestamp
 * 2. Expense description support
 */

import {
    updateTransactionAmount,
    addMoreToTransaction,
    deductFromTransaction,
    addExpense,
    ExpenseService,
} from '../../utils/database';
import { supabase } from '../../utils/supabaseClient';

// Mock supabaseClient
jest.mock('../../utils/supabaseClient', () => {
    const mockUpdate = jest.fn().mockReturnThis();
    const mockEq = jest.fn().mockResolvedValue({ error: null });
    const mockInsert = jest.fn().mockReturnThis();
    const mockSelect = jest.fn().mockReturnThis();
    const mockGte = jest.fn().mockReturnThis();
    const mockLt = jest.fn().mockResolvedValue({ data: [], error: null });

    return {
        supabase: {
            from: jest.fn(() => ({
                update: mockUpdate,
                insert: mockInsert,
                select: mockSelect,
                eq: mockEq,
                gte: mockGte,
                lt: mockLt,
            })),
        },
    };
});

describe('Lending and Borrowing Minus & Timestamp Tests', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('updateTransactionAmount should update amount and set date to ISO timestamp', async () => {
        const updateMock = jest.fn().mockReturnThis();
        const eqMock = jest.fn().mockResolvedValue({ error: null });

        (supabase.from as jest.Mock).mockReturnValue({
            update: updateMock,
            eq: eqMock,
        });

        await updateTransactionAmount('lending', 101, 750);

        expect(supabase.from).toHaveBeenCalledWith('lendings');
        expect(updateMock).toHaveBeenCalledWith(
            expect.objectContaining({
                amount: 750,
                date: expect.any(String),
            })
        );
        expect(eqMock).toHaveBeenCalledWith('id', 101);
    });

    it('deductFromTransaction should subtract from current balance and update timestamp', async () => {
        const updateMock = jest.fn().mockReturnThis();
        const eqMock = jest.fn().mockResolvedValue({ error: null });

        (supabase.from as jest.Mock).mockReturnValue({
            update: updateMock,
            eq: eqMock,
        });

        // Current balance is 1000, deduct 400 => new balance 600
        await deductFromTransaction('borrowing', 202, 400, 1000);

        expect(supabase.from).toHaveBeenCalledWith('borrowings');
        expect(updateMock).toHaveBeenCalledWith(
            expect.objectContaining({
                amount: 600,
                date: expect.any(String),
            })
        );
        expect(eqMock).toHaveBeenCalledWith('id', 202);
    });

    it('addMoreToTransaction should add to current balance and update timestamp', async () => {
        const updateMock = jest.fn().mockReturnThis();
        const eqMock = jest.fn().mockResolvedValue({ error: null });

        (supabase.from as jest.Mock).mockReturnValue({
            update: updateMock,
            eq: eqMock,
        });

        // Current balance is 500, add 300 => new balance 800
        await addMoreToTransaction('lending', 303, 300, 500);

        expect(supabase.from).toHaveBeenCalledWith('lendings');
        expect(updateMock).toHaveBeenCalledWith(
            expect.objectContaining({
                amount: 800,
                date: expect.any(String),
            })
        );
        expect(eqMock).toHaveBeenCalledWith('id', 303);
    });
});

describe('Expense Description Tests', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('addExpense should pass description to supabase insert', async () => {
        const insertMock = jest.fn().mockResolvedValue({ error: null });

        (supabase.from as jest.Mock).mockReturnValue({
            insert: insertMock,
        });

        const expenseData = {
            amount: 250,
            category_id: 1,
            user_id: 'user-123',
            expense_method: 'upi',
            expense_date: '2026-11-13T10:00:00.000Z',
            description: 'Lunch with colleagues',
        };

        await addExpense(expenseData);

        expect(supabase.from).toHaveBeenCalledWith('expenses');
        expect(insertMock).toHaveBeenCalledWith([expenseData]);
    });

    it('fetchExpensesForDate should include description in selected fields and mapped items', async () => {
        const mockRows = [
            {
                id: 'exp-1',
                amount: 150,
                description: 'Coffee & croissant',
                expense_date: '2026-11-13T09:30:00.000Z',
                expense_method: 'upi',
                category: { id: 1, name: 'Food' },
            },
        ];

        const selectMock = jest.fn().mockReturnThis();
        const eqMock = jest.fn().mockReturnThis();
        const gteMock = jest.fn().mockReturnThis();
        const ltMock = jest.fn().mockResolvedValue({ data: mockRows, error: null });

        (supabase.from as jest.Mock).mockReturnValue({
            select: selectMock,
            eq: eqMock,
            gte: gteMock,
            lt: ltMock,
        });

        const result = await ExpenseService.fetchExpensesForDate('user-123', '2026-11-13');

        expect(supabase.from).toHaveBeenCalledWith('expenses');
        expect(result.expenses).toHaveLength(1);
        expect(result.expenses[0].individualExpenses[0].description).toBe('Coffee & croissant');
        expect(result.total).toBe(150);
    });
});
