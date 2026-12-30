import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from './supabaseClient';
import { getValueFor, save, saveCategory, deleteValueFor } from './secureStore';
import { addCalendarDays, expenseDateKey, expensePeriodRange } from './expenseDates';

// PostgREST limits rows per response. Page every query so large months and
// years retain all expenses, including the last months of the year.
async function fetchExpenseRows(userID: string, start: string, endExclusive: string, columns: string): Promise<any[]> {
  const rows: any[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('expenses')
      .select(columns)
      .eq('user_id', userID)
      .gte('expense_date', start)
      .lt('expense_date', endExclusive)
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = data || [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

const OFFLINE_EXPENSE_QUEUE_KEY = 'offline_expenses_queue_v1';
let activeSyncPromise: Promise<{ synced: number; failed: number; remaining: number }> | null = null;
const syncedLocalIdsInSession = new Set<string>();

export async function isDeviceOnline(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    return Boolean(state.isConnected && state.isInternetReachable !== false);
  } catch {
    return true;
  }
}

function isNetworkError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('network') ||
    msg.includes('fetch failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('timeout') ||
    msg.includes('offline')
  );
}

export async function getOfflineExpenseQueue(userId?: string): Promise<any[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_EXPENSE_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed : [];
    if (!userId) return list;
    return list.filter((item) => String(item.user_id) === String(userId));
  } catch {
    return [];
  }
}

export async function getPendingOfflineExpenseCount(userId?: string): Promise<number> {
  const queue = await getOfflineExpenseQueue(userId);
  let legacyCount = 0;
  try {
    const legacyRaw = await getValueFor('expense');
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) {
        legacyCount = userId
          ? parsed.filter((item) => String(item.user_id) === String(userId)).length
          : parsed.length;
      }
    }
  } catch {
    // ignore
  }
  return queue.length + legacyCount;
}

async function enqueueOfflineExpense(expense: any): Promise<void> {
  const queue = await getOfflineExpenseQueue();
  queue.push({
    ...expense,
    _localId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    _queuedAt: new Date().toISOString(),
  });
  await AsyncStorage.setItem(OFFLINE_EXPENSE_QUEUE_KEY, JSON.stringify(queue));
}

// Transfer a native widget entry into the existing offline queue before syncing.
// The stable local ID makes a repeated transfer harmless.
export async function queueWidgetExpense(expense: any, widgetId: string): Promise<void> {
  const queue = await getOfflineExpenseQueue();
  const localId = 'widget_' + widgetId;
  if (queue.some((item) => item._localId === localId)) return;
  const { _widgetId, ...payload } = expense;
  queue.push({ ...payload, _localId: localId, _queuedAt: new Date().toISOString() });
  await AsyncStorage.setItem(OFFLINE_EXPENSE_QUEUE_KEY, JSON.stringify(queue));
}


/**
 * Adds a new category for the user.
 * @param name - The category name.
 * @param userID - The user's ID.
 * @returns The newly created category.
 */
export async function addCategory(name: string, userID: string) {
  const { data, error } = await supabase
    .from('categories')
    .insert([{ name, user_id: userID }])
    .select('*');

  if (error) throw new Error(error.message);
  return data;
}

/**
 * Adds an expense for the user. Automatically queues offline when disconnected
 * or when a network error occurs, and syncs once back online.
 * @param expense - The expense data to insert.
 * @returns `{ offline: boolean }` indicating whether it was queued offline.
 */
export async function addExpense(expense: any): Promise<{ offline: boolean }> {
  const { _localId, _queuedAt, _pendingSync, ...cleanPayload } = expense || {};

  const online = await isDeviceOnline();
  if (!online) {
    await enqueueOfflineExpense(cleanPayload);
    return { offline: true };
  }

  try {
    const { error } = await supabase
      .from('expenses')
      .insert([cleanPayload]);

    if (error) {
      if (isNetworkError(error)) {
        await enqueueOfflineExpense(cleanPayload);
        return { offline: true };
      }
      throw new Error(error.message);
    }

    return { offline: false };
  } catch (err: any) {
    if (isNetworkError(err)) {
      await enqueueOfflineExpense(cleanPayload);
      return { offline: true };
    }
    throw err;
  }
}

/**
 * Deletes all expenses for a given category ID.
 * @param categoryID - The category ID to delete expenses from.
 */
export async function deleteExpensesByCategory(categoryID: number) {
  const { error } = await supabase
    .from('expenses')
    .delete()
    .eq('category_id', categoryID);

  if (error) throw new Error(error.message);
}

/**
 * Deletes a category by its ID.
 * @param categoryID - The ID of the category to delete.
 */
export async function deleteCategory(categoryID: number) {
  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', categoryID);

  if (error) throw new Error(error.message);
}

/**
 * Renames an existing category by its ID.
 * @param categoryID - The ID of the category to rename.
 * @param newName - The new name for the category.
 * @returns The updated category data.
 */
export async function renameCategory(categoryID: number, newName: string) {
  const { data, error } = await supabase
    .from('categories')
    .update({ name: newName })
    .eq('id', categoryID)
    .select('*');

  if (error) throw new Error(error.message);
  return data;
}

/**
 * Fetches categories from Supabase for the logged-in user and
 * saves them securely.
 * 
 * @returns {Promise<any[] | null>} - Array of categories or null on error.
 */
export async function fetchAndSaveCategories(): Promise<any[] | null> {
  const user_id = await getValueFor('user_id');

  const { data, error } = await supabase
    .from('categories')
    .select('id, name')
    .eq('user_id', user_id);

  if (error) {
    console.error('Error fetching categories:', error);
    return null;
  }

  if (data) {
    await saveCategory('categories', data);
    return data;
  }

  return null;
}

/**
 * Loads categories from secure storage.
 * 
 * @returns {Promise<any[] | null>} - Array of categories or null if not found.
 */
export async function loadStoredCategories(): Promise<any[] | null> {
  try {
    const asyncData = await AsyncStorage.getItem('categories');
    if (asyncData) {
      return JSON.parse(asyncData);
    }
    // One-time migration from legacy SecureStore
    const legacyCategories = await getValueFor('categories');
    if (legacyCategories) {
      await AsyncStorage.setItem('categories', legacyCategories);
      await deleteValueFor('categories').catch(() => {});
      return JSON.parse(legacyCategories);
    }
  } catch (err) {
    console.warn('Error loading stored categories:', err);
  }
  return null;
}

/**
 * Syncs locally queued expense data to Supabase and preserves any failed items.
 * Uses a synchronous single-flight promise lock so rapid NetInfo reconnect events
 * never double-insert the same queued expenses.
 */
export function syncLocalExpenses(): Promise<{
  synced: number;
  failed: number;
  remaining: number;
}> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    let synced = 0;
    let failed = 0;

    try {
      const online = await isDeviceOnline();
      if (!online) {
        const remaining = await getOfflineExpenseQueueCountSafe();
        return { synced: 0, failed: 0, remaining };
      }

      const queue = await getOfflineExpenseQueue();

      // Drain any legacy SecureStore queue into the same sync pass
      let legacyItems: any[] = [];
      const legacyRaw = await getValueFor('expense');
      if (legacyRaw) {
        try {
          const parsed = JSON.parse(legacyRaw);
          if (Array.isArray(parsed)) legacyItems = parsed;
        } catch {
          legacyItems = [];
        }
      }

      const combined = [...queue, ...legacyItems];
      if (combined.length === 0) {
        return { synced: 0, failed: 0, remaining: 0 };
      }

      const failedLegacyItems: any[] = [];
      const newlySyncedIds = new Set<string>();

      for (const item of combined) {
        const localId = item._localId ? String(item._localId) : null;
        if (localId && syncedLocalIdsInSession.has(localId)) {
          newlySyncedIds.add(localId);
          continue;
        }

        const { _localId, _queuedAt, _pendingSync, ...cleanPayload } = item;
        const { error } = await supabase.from('expenses').insert([cleanPayload]);
        if (error) {
          console.warn('Failed to sync offline expense:', error.message);
          failed += 1;
          if (!localId) {
            failedLegacyItems.push(item);
          }
        } else {
          synced += 1;
          if (localId) {
            syncedLocalIdsInSession.add(localId);
            newlySyncedIds.add(localId);
          }
        }
      }

      // Re-read queue so any items added mid-sync are preserved
      const latestQueue = await getOfflineExpenseQueue();
      const remainingQueue = [
        ...latestQueue.filter((item) => !item._localId || !newlySyncedIds.has(String(item._localId))),
        ...failedLegacyItems,
      ];

      if (remainingQueue.length > 0) {
        await AsyncStorage.setItem(OFFLINE_EXPENSE_QUEUE_KEY, JSON.stringify(remainingQueue));
      } else {
        await AsyncStorage.removeItem(OFFLINE_EXPENSE_QUEUE_KEY);
      }

      if (legacyRaw) {
        await deleteValueFor('expense');
      }

      return { synced, failed, remaining: remainingQueue.length };
    } catch (error) {
      console.error('Error syncing offline expenses with Supabase:', error);
      const remaining = await getOfflineExpenseQueueCountSafe();
      return { synced, failed, remaining };
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

async function getOfflineExpenseQueueCountSafe(): Promise<number> {
  try {
    return await getPendingOfflineExpenseCount();
  } catch {
    return 0;
  }
}

/**
 * Interface definitions for database operations
 */
export interface Expense {
  id: string;
  amount: number;
  expense_date: string;
  expense_method: string;
  category: string;
  category_id: string;
  description?: string;
}

export interface FetchExpensesForDateResult {
  expenses: AggregatedExpense[];
  total: number;
}

// Define a new type for aggregated expenses
export interface AggregatedExpense {
  category: string;
  totalAmount: number;
  individualExpenses: Expense[]; // Array to hold the original expense objects
}
export interface User {
  user_id: string;
  budget: number;
}

/**
 * Expense-related database operations
 */
export class ExpenseService {
  
  /**
   * Fetches expenses for a specific date and user
   * @param userID - The user's unique identifier
   * @param selectedDate - Date in YYYY-MM-DD format
   * @returns Promise containing aggregated expenses and total amount
   */
  static async fetchExpensesForDate(
    userID: string, 
    selectedDate: string
  ): Promise<FetchExpensesForDateResult> {
   if (!userID) {
      console.warn('userID not provided, cannot fetch expenses.');
      return { expenses: [], total: 0 };
    }

    const cacheKey = `cache_expenses_${userID}_${selectedDate}`;
    let remoteRows: any[] | null = null;

    try {
      const online = await isDeviceOnline();
      if (online) {
        const { data, error } = await supabase
          .from('expenses')
          .select(
            `
          id,
          amount,
          description,
          expense_date,
          expense_method,
          category:categories (id, name) // Fetch category ID and name
        `
          )
          .eq('user_id', userID)
          .gte('expense_date', `${selectedDate}T00:00:00.000Z`)
          .lt('expense_date', `${selectedDate}T23:59:59.999Z`);

        if (!error && data) {
          remoteRows = data;
          await AsyncStorage.setItem(cacheKey, JSON.stringify(data)).catch(() => {});
        } else if (error) {
          console.error('Error fetching expenses for the selected date:', error.message);
        }
      }

      if (remoteRows === null) {
        const cachedRaw = await AsyncStorage.getItem(cacheKey);
        remoteRows = cachedRaw ? JSON.parse(cachedRaw) : [];
      }

      // Merge any pending offline expenses for this date
      const pending = await getOfflineExpenseQueue(userID);
      const pendingForDate = pending.filter(
        (item) => String(item.expense_date || '').split('T')[0] === selectedDate
      );

      let storedCats: any[] = [];
      if (pendingForDate.length > 0) {
        storedCats = (await loadStoredCategories()) || [];
      }

      const pendingMapped = pendingForDate.map((item) => {
        const matchedCat = storedCats.find((c) => String(c.id) === String(item.category_id));
        return {
          id: item._localId || `offline_${item.expense_date}`,
          amount: Number(item.amount) || 0,
          description: item.description ? `${item.description} (Pending sync)` : 'Pending sync',
          expense_date: item.expense_date,
          expense_method: item.expense_method,
          category: {
            id: item.category_id,
            name: matchedCat?.name || 'Offline',
          },
        };
      });

      const combinedRows = [...(remoteRows || []), ...pendingMapped];

      // Aggregate expenses by category
      const aggregatedExpensesMap = combinedRows.reduce((acc: Map<string, AggregatedExpense>, item: any) => {
        const categoryName = item.category?.name || 'Unknown';
        const categoryId = item.category?.id || '';

        const individualExpense: Expense = {
          id: item.id,
          amount: item.amount,
          description: item.description || undefined,
          expense_date: item.expense_date,
          expense_method: item.expense_method,
          category: categoryName,
          category_id: categoryId, // Store the actual category ID
        };

        if (acc.has(categoryName)) {
          const existingAgg = acc.get(categoryName)!;
          existingAgg.totalAmount += item.amount;
          existingAgg.individualExpenses.push(individualExpense);
        } else {
          acc.set(categoryName, {
            category: categoryName,
            totalAmount: item.amount,
            individualExpenses: [individualExpense],
          });
        }
        return acc;
      }, new Map<string, AggregatedExpense>());

      const aggregatedExpenses: AggregatedExpense[] = Array.from(aggregatedExpensesMap.values());

      const total = aggregatedExpenses.reduce(
        (sum: number, expense: AggregatedExpense) => sum + expense.totalAmount,
        0
      );

      return { expenses: aggregatedExpenses, total };
    } catch (error) {
      console.error('Unexpected error fetching expenses for date:', error);
      return { expenses: [], total: 0 };
    }
  }

  /**
   * Fetches total expenses for the current month for a specific user
   * @param userID - The user's unique identifier
   * @param referenceDate - Optional reference date to query month for (defaults to today)
   * @returns Promise containing the total monthly expense amount
   */
  static async fetchTotalExpenseForMonth(userID: string, referenceDate?: Date | string): Promise<number> {
    if (!userID) {
      console.warn('userID not provided, cannot fetch month expenses.');
      return 0;
    }

    try {
      const today = expenseDateKey(referenceDate);
      const monthKey = today.slice(0, 7);
      const cacheKey = `cache_month_total_${userID}_${monthKey}`;
      const { start, end } = expensePeriodRange(today, 'month');

      let remoteTotal: number | null = null;
      const online = await isDeviceOnline();

      if (online) {
        try {
          const data = await fetchExpenseRows(userID, start, addCalendarDays(end, 1), 'amount');
          remoteTotal = data.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
          await AsyncStorage.setItem(cacheKey, String(remoteTotal)).catch(() => {});
        } catch (error) {
          console.error('Error fetching total expenses for the current month:', error);
        }
      }

      if (remoteTotal === null) {
        const cached = await AsyncStorage.getItem(cacheKey);
        remoteTotal = cached ? Number(cached) || 0 : 0;
      }

      const pending = await getOfflineExpenseQueue(userID);
      const pendingMonthTotal = pending
        .filter((item) => String(item.expense_date || '').startsWith(monthKey))
        .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

      return remoteTotal + pendingMonthTotal;
    } catch (error) {
      console.error('Unexpected error fetching monthly expenses:', error);
      return 0;
    }
  }

  /**
   * Deletes an expense by ID
   * @param expenseId - The expense ID to delete
   * @returns Promise indicating success or failure
   */
  static async deleteExpense(expenseId: string): Promise<boolean> {
    if (!expenseId) {
      console.warn('Expense ID not provided, cannot delete expense.');
      return false;
    }

    try {
      const { error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', expenseId);

      if (error) {
        console.error('Error deleting expense:', error.message);
        return false;
      }

      console.log('Expense deleted successfully.');
      return true;
    } catch (error) {
      console.error('Unexpected error deleting expense:', error);
      return false;
    }
  }

  /**
   * Updates an existing expense
   * @param expenseId - The expense ID to update
   * @param updatedData - Object containing updated expense data
   * @returns Promise indicating success or failure
   */
  static async updateExpense(
    expenseId: string,
    updatedData: {
      amount?: number;
      category_id?: string;
      expense_method?: string;
      expense_date?: string;
      description?: string;
    }
  ): Promise<boolean> {
    if (!expenseId) {
      console.warn('Expense ID not provided, cannot update expense.');
      return false;
    }

    try {
      const updateObject: any = {};
      
      if (updatedData.amount !== undefined) updateObject.amount = updatedData.amount;
      if (updatedData.category_id !== undefined) updateObject.category_id = updatedData.category_id;
      if (updatedData.description !== undefined) updateObject.description = updatedData.description.trim() || null;
      if (updatedData.expense_method !== undefined) updateObject.expense_method = updatedData.expense_method;
      if (updatedData.expense_date !== undefined) updateObject.expense_date = updatedData.expense_date;
      console.log('updateObject date:', updateObject.expense_date)
      const { data, error } = await supabase
        .from('expenses')
        .update(updateObject)
        .eq('id', expenseId);

      if (error) {
        console.error('Error updating expense:', error.message);
        return false;
      }

      console.log('Expense updated successfully:', data);
      return true;
    } catch (error) {
      console.error('Unexpected error updating expense:', error);
      return false;
    }
  }

  /**
   * Creates a new expense
   * @param expenseData - Object containing expense data
   * @returns Promise containing the created expense or null if failed
   */
  static async createExpense(expenseData: {
    user_id: string;
    amount: number;
    category_id: string;
    expense_method: string;
    expense_date: string;
    description?: string;
  }): Promise<Expense | null> {
    try {
      const payload: Record<string, any> = {
        user_id: expenseData.user_id,
        amount: expenseData.amount,
        category_id: expenseData.category_id,
        expense_method: expenseData.expense_method,
        expense_date: expenseData.expense_date || new Date().toISOString(),
      };
      if (expenseData.description && expenseData.description.trim()) {
        payload.description = expenseData.description.trim();
      }
      const { data, error } = await supabase
        .from('expenses')
        .insert([payload])
        .select()
        .single();

      if (error) {
        console.error('Error creating expense:', error.message);
        return null;
      }

      console.log('Expense created successfully:', data);
      return data;
    } catch (error) {
      console.error('Unexpected error creating expense:', error);
      return null;
    }
  }
}

/**
 * User-related database operations
 */
export class UserService {
  
  /**
   * Fetches user budget by user ID
   * @param userID - The user's unique identifier
   * @returns Promise containing the user's budget amount
   */
  static async getUserBudget(userID: string): Promise<number> {
    if (!userID) {
      console.warn('userID not provided, cannot fetch budget.');
      return 0;
    }

    try {
      const { data, error } = await supabase
        .from('users')
        .select('budget')
        .eq('user_id', userID);

      if (error) {
        console.error('Error fetching user budget:', error.message);
        return 0;
      }

      if (data && data.length > 0) {
        return data[0].budget || 0;
      } else {
        console.warn('No budget found for user');
        return 0;
      }
    } catch (error) {
      console.error('Unexpected error fetching user budget:', error);
      return 0;
    }
  }

  /**
   * Updates user budget
   * @param userID - The user's unique identifier
   * @param newBudget - The new budget amount
   * @returns Promise indicating success or failure
   */
  static async updateUserBudget(userID: string, newBudget: number): Promise<boolean> {
    if (!userID) {
      console.warn('userID not provided, cannot update budget.');
      return false;
    }

    if (newBudget < 0) {
      console.warn('Budget cannot be negative.');
      return false;
    }

    try {
      const { data, error } = await supabase
        .from('users')
        .update({ budget: newBudget })
        .eq('user_id', userID)
        .select('user_id');

      if (error) {
        console.error('Error updating budget in Supabase:', error.message);
        return false;
      }

      if (!data || data.length === 0) {
        const { data: authData } = await supabase.auth.getUser();
        const authUser = authData?.user;
        const { error: insertErr } = await supabase.from('users').insert([
          {
            user_id: userID,
            budget: newBudget,
            email: authUser?.email || null,
            name: authUser?.user_metadata?.full_name || 'User',
            created_at: authUser?.created_at || new Date().toISOString(),
          },
        ]);
        if (insertErr) {
          console.error('Error inserting missing user budget row:', insertErr.message);
          return false;
        }
      }

      console.log('Budget successfully updated in Supabase');
      return true;
    } catch (error) {
      console.error('Unexpected error updating budget:', error);
      return false;
    }
  }

  /**
   * Creates a new user
   * @param userData - Object containing user data
   * @returns Promise containing the created user or null if failed
   */
  static async createUser(userData: {
    user_id: string;
    email?: string;
    budget?: number;
  }): Promise<User | null> {
    try {
      const { data, error } = await supabase
        .from('users')
        .insert([{
          user_id: userData.user_id,
          email: userData.email,
          budget: userData.budget || 0,
        }])
        .select()
        .single();

      if (error) {
        console.error('Error creating user:', error.message);
        return null;
      }

      console.log('User created successfully:', data);
      return data;
    } catch (error) {
      console.error('Unexpected error creating user:', error);
      return null;
    }
  }

  /**
   * Fetches user profile by user ID
   * @param userID - The user's unique identifier
   * @returns Promise containing user data or null if not found
   */
  static async getUserProfile(userID: string): Promise<User | null> {
    if (!userID) {
      console.warn('userID not provided, cannot fetch user profile.');
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('user_id', userID)
        .single();

      if (error) {
        console.error('Error fetching user profile:', error.message);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Unexpected error fetching user profile:', error);
      return null;
    }
  }
}

/**
 * Category-related database operations
 */
export class CategoryService {
  
  /**
   * Fetches all categories
   * @returns Promise containing array of categories
   */
  static async getAllCategories(): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('name');

      if (error) {
        console.error('Error fetching categories:', error.message);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Unexpected error fetching categories:', error);
      return [];
    }
  }

  /**
   * Creates a new category
   * @param categoryName - The name of the category
   * @returns Promise containing the created category or null if failed
   */
  static async createCategory(categoryName: string): Promise<any | null> {
    if (!categoryName?.trim()) {
      console.warn('Category name not provided or empty.');
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('categories')
        .insert([{ name: categoryName.trim() }])
        .select()
        .single();

      if (error) {
        console.error('Error creating category:', error.message);
        return null;
      }

      console.log('Category created successfully:', data);
      return data;
    } catch (error) {
      console.error('Unexpected error creating category:', error);
      return null;
    }
  }
}


export interface Transaction {
  id: number;
  amount: number;
  person_name: string;
  date: string;
  user_id?: string;
  description?: string;
}

type TransactionType = 'lending' | 'borrowing';

/**
 * Fetches transactions for a given user and type.
 * @param userID - The user's ID.
 * @param type - 'lending' or 'borrowing'.
 * @returns Array of transactions.
 */
export const fetchTransactions = async (
  userID: string,
  type: TransactionType
): Promise<Transaction[]> => {
  const { data, error } = await supabase
    .from(type === 'lending' ? 'lendings' : 'borrowings')
    .select('*')
    .eq('user_id', userID)
    .order('date', { ascending: false });

  if (error) throw error;
  return data || [];
};

/**
 * Adds a new transaction.
 * @param userID - The user's ID.
 * @param type - 'lending' or 'borrowing'.
 * @param transactionData - The transaction details.
 * @returns The newly added transaction.
 */
export const addTransaction = async (
  userID: string,
  type: TransactionType,
  transactionData: Omit<Transaction, 'id' | 'date'>
): Promise<Transaction> => {
  const { data, error } = await supabase
    .from(type === 'lending' ? 'lendings' : 'borrowings')
    .insert([{ ...transactionData, user_id: userID }])
    .select('*');

  if (error) throw error;
  return data?.[0];
};

/**
 * Deletes a transaction by ID.
 * @param type - 'lending' or 'borrowing'.
 * @param transactionId - The transaction ID.
 */
export const deleteTransaction = async (
  type: TransactionType,
  transactionId: number
): Promise<void> => {
  const { error } = await supabase
    .from(type === 'lending' ? 'lendings' : 'borrowings')
    .delete()
    .eq('id', transactionId);

  if (error) throw error;
};

/**
 * Updates the amount of an existing transaction and updates its last modified timestamp.
 * @param type - 'lending' or 'borrowing'.
 * @param transactionId - The transaction ID.
 * @param newAmount - The new total amount.
 */
export const updateTransactionAmount = async (
  type: TransactionType,
  transactionId: number,
  newAmount: number
): Promise<void> => {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from(type === 'lending' ? 'lendings' : 'borrowings')
    .update({ amount: newAmount, date: now })
    .eq('id', transactionId);

  if (error) throw error;
};

/**
 * Adds more amount to an existing transaction (e.g. person borrows more).
 * @param type - 'lending' or 'borrowing'.
 * @param transactionId - The transaction ID.
 * @param additionalAmount - The extra amount to add.
 * @param currentAmount - The current amount on the record.
 */
export const addMoreToTransaction = async (
  type: TransactionType,
  transactionId: number,
  additionalAmount: number,
  currentAmount: number
): Promise<void> => {
  return updateTransactionAmount(type, transactionId, currentAmount + additionalAmount);
};

/**
 * Deducts amount from an existing transaction (e.g. partial payback).
 * @param type - 'lending' or 'borrowing'.
 * @param transactionId - The transaction ID.
 * @param deductAmount - The amount to subtract.
 * @param currentAmount - The current amount on the record.
 */
export const deductFromTransaction = async (
  type: TransactionType,
  transactionId: number,
  deductAmount: number,
  currentAmount: number
): Promise<void> => {
  return updateTransactionAmount(type, transactionId, Math.max(0, currentAmount - deductAmount));
};

export interface TransactionHistoryEntry {
  id: number;
  user_id: string;
  transaction_id: number;
  type: TransactionType;
  person_name: string;
  action: 'added' | 'repaid' | 'settled';
  delta: number;
  balance_after: number;
  note?: string | null;
  created_at: string;
}

/**
 * Fetches all transaction history entries for a user and type from Supabase.
 */
export const fetchTransactionHistory = async (
  userID: string,
  type: TransactionType
): Promise<TransactionHistoryEntry[]> => {
  const { data, error } = await supabase
    .from('transaction_history')
    .select('*')
    .eq('user_id', userID)
    .eq('type', type)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data || []) as TransactionHistoryEntry[];
};

/**
 * Inserts a transaction history event into Supabase.
 */
export const addTransactionHistoryEntry = async (
  entry: Omit<TransactionHistoryEntry, 'id' | 'created_at'> & { created_at?: string }
): Promise<TransactionHistoryEntry> => {
  const payload = {
    user_id: entry.user_id,
    transaction_id: entry.transaction_id,
    type: entry.type,
    person_name: entry.person_name,
    action: entry.action,
    delta: entry.delta,
    balance_after: entry.balance_after,
    note: entry.note?.trim() || null,
    ...(entry.created_at ? { created_at: entry.created_at } : {}),
  };

  const { data, error } = await supabase
    .from('transaction_history')
    .insert([payload])
    .select('*')
    .single();

  if (error) throw error;
  return data as TransactionHistoryEntry;
};

/**
 * Fetches expenses for a specific user.
 *
 * @param userID - The ID of the user whose expenses are to be fetched.
 * @param startDate - The date from the date will be fetched.
 * @param endDate - The date upto the data will be fetched.
 * @returns A Promise resolving to the fetched data or throwing an error.
 */
export async function fetchUserExpenses(userID: string, startDate: string, endDate: string) {
  // --- Input Validation ---
  if (!userID) {
    throw new Error('Invalid or missing userID.');
  }
  if (!startDate || !endDate) {
    throw new Error('A valid start and end date must be provided.');
  }

  const columns = `
      id,
      amount,
      description,
      expense_date,
      expense_method,
      category:categories ( name )
    `;
  return fetchExpenseRows(userID, expenseDateKey(startDate), addCalendarDays(expenseDateKey(endDate), 1), columns);
}

/**
 * Fetches expenses for a user within a given date range.
 *
 * @param userID - The ID of the user
 * @param startDate - Start date string (YYYY-MM-DD)
 * @param endDate - End date string (YYYY-MM-DD)
 * @returns Promise resolving to array of expenses or throws an error
 */
export async function fetchExpensesBetweenDates(userID: string, startDate: string, endDate: string) {
  const { data, error } = await supabase
    .from('expenses')
    .select('amount, category:categories ( name )')
    .eq('user_id', userID)
    .gte('expense_date', startDate)
    .lte('expense_date', endDate);

  if (error) {
    console.error('Supabase fetch error:', error.message);
    throw error;
  }

  return data;
}

/**
 * Fetches all categories for a given user.
 *
 * @param userID - The ID of the user
 * @returns Promise resolving to array of category objects
 */
export async function getCategoriesForUser(userID: string) {
  const online = await isDeviceOnline();
  if (!online) {
    return (await loadStoredCategories()) || [];
  }

  try {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .eq('user_id', userID);

    if (error) {
      console.error('Supabase getCategoriesForUser error:', error.message);
      const cached = await loadStoredCategories();
      if (cached) return cached;
      throw error;
    }

    if (data) {
      await saveCategory('categories', data).catch(() => {});
    }
    return data || [];
  } catch (err) {
    const cached = await loadStoredCategories();
    if (cached) return cached;
    throw err;
  }
}

/**
 * Fetch user info from the 'users' table based on user ID.
 * @param userId - The user's unique identifier.
 * @returns User data or error.
 */
export async function fetchUserInfoById(userId: string) {
  const { data, error } = await supabase
    .from('users')
    .select('name, email, created_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return { data: null, error };
  }

  if (data) {
    return { data, error: null };
  }

  // Self-heal if public.users row is missing for a valid authenticated user
  const { data: authData } = await supabase.auth.getUser();
  const authUser = authData?.user;
  if (authUser && authUser.id === userId) {
    const fallbackRow = {
      user_id: userId,
      name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'User',
      email: authUser.email || '',
      created_at: authUser.created_at || new Date().toISOString(),
    };
    await supabase.from('users').insert([fallbackRow]).select('name, email, created_at').maybeSingle();
    return { data: fallbackRow, error: null };
  }

  return { data: null, error: null };
}

/**
 * Logs out the current user from Supabase.
 * @returns Error if any during sign-out.
 */
export async function logoutUser() {
  return await supabase.auth.signOut();
}

/**
 * Delete all expense records for a specific user.
 * @param userId - The user's unique identifier.
 * @returns Error if any during deletion.
 */
export async function deleteUserExpenses(userId: string) {
  return await supabase
    .from('expenses')
    .delete()
    .eq('user_id', userId);
}

/**
 * Delete a user from the 'users' table.
 * @param userId - The user's unique identifier.
 * @returns Error if any during deletion.
 */
export async function deleteUserAccount(userId: string) {
  return await supabase
    .from('users')
    .delete()
    .eq('user_id', userId);
}

export async function exportUserExpenses(userId: string) {
  try {
    const { data, error } = await supabase
      .from('expenses')
      .select('description, amount, expense_date, expense_method, categories(name)') // Select desired columns and join with categories
      .eq('user_id', userId)
      .csv(); // Request data as CSV

    if (error) {
      console.error('Error exporting expenses:', error.message);
      return { data: null, error };
    }

    return { data, error: null };
  } catch (err) {
    console.error('Unexpected error during expenses export:', err);
    return { data: null, error: new Error('An unexpected error occurred during expenses export.') };
  }
}

export async function exportUserBorrowings(userId: string) {
  try {
    const { data, error } = await supabase
      .from('borrowings')
      .select('person_name, amount, date, description')
      .eq('user_id', userId)
      .csv();

    if (error) {
      console.error('Error exporting borrowings:', error.message);
      return { data: null, error };
    }

    return { data, error: null };
  } catch (err) {
    console.error('Unexpected error during borrowings export:', err);
    return { data: null, error: new Error('An unexpected error occurred during borrowings export.') };
  }
}

export async function exportUserLendings(userId: string) {
  try {
    const { data, error } = await supabase
      .from('lendings')
      .select('person_name, amount, date, description')
      .eq('user_id', userId)
      .csv();

    if (error) {
      console.error('Error exporting lendings:', error.message);
      return { data: null, error };
    }

    return { data, error: null };
  } catch (err) {
    console.error('Unexpected error during lendings export:', err);
    return { data: null, error: new Error('An unexpected error occurred during lendings export.') };
  }
}

// ---------------------------------------------------------------------------
// Advanced Tools: Category Merge, Expense Move, Cleanup, Payment Normalization,
// and Duplicate Expense Detection
// ---------------------------------------------------------------------------

export interface CategoryStat {
  id: number | string;
  name: string;
  expenseCount: number;
  totalAmount: number;
  recurringCount: number;
}

export interface PaymentMethodStat {
  method: string;
  count: number;
  totalAmount: number;
}

export interface DuplicateExpenseGroup {
  key: string;
  date: string;
  categoryName: string;
  amount: number;
  items: {
    id: string | number;
    amount: number;
    expense_date: string;
    expense_method: string | null;
    description: string | null;
  }[];
}

const RECURRING_STORAGE_PREFIX = 'recurring_expenses_';

async function updateLocalCategoryReferences(
  userId: string,
  fromCategoryIds: (string | number)[],
  toCategoryId: string | number,
  toCategoryName: string
): Promise<number> {
  const fromSet = new Set(fromCategoryIds.map((id) => String(id)));
  let updatedRecurringCount = 0;

  // 1. Update recurring expenses in AsyncStorage so scheduled rules don't break
  try {
    const storageKey = `${RECURRING_STORAGE_PREFIX}${userId}`;
    const raw = await AsyncStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        let changed = false;
        const next = parsed.map((item: any) => {
          if (fromSet.has(String(item.category_id))) {
            changed = true;
            updatedRecurringCount += 1;
            return {
              ...item,
              category_id: String(toCategoryId),
              category_name: toCategoryName,
              updated_at: new Date().toISOString(),
            };
          }
          return item;
        });
        if (changed) {
          await AsyncStorage.setItem(storageKey, JSON.stringify(next));
        }
      }
    }
  } catch (err) {
    console.warn('Failed to update recurring expenses during category migration:', err);
  }

  // 2. Update any offline-queued expenses in AsyncStorage (and migrate legacy SecureStore if present)
  try {
    const queue = await getOfflineExpenseQueue();
    if (queue.length > 0) {
      let changed = false;
      const next = queue.map((item: any) => {
        if (fromSet.has(String(item.category_id))) {
          changed = true;
          return { ...item, category_id: toCategoryId };
        }
        return item;
      });
      if (changed) {
        await AsyncStorage.setItem(OFFLINE_EXPENSE_QUEUE_KEY, JSON.stringify(next));
      }
    }

    const localExpenseRaw = await getValueFor('expense');
    if (localExpenseRaw) {
      const localExpenses = JSON.parse(localExpenseRaw);
      if (Array.isArray(localExpenses)) {
        const migrated = localExpenses.map((item: any) =>
          fromSet.has(String(item.category_id))
            ? { ...item, category_id: toCategoryId }
            : item
        );
        const latestQueue = await getOfflineExpenseQueue();
        await AsyncStorage.setItem(
          OFFLINE_EXPENSE_QUEUE_KEY,
          JSON.stringify([...latestQueue, ...migrated])
        );
        await deleteValueFor('expense').catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Failed to update offline expenses during category migration:', err);
  }

  return updatedRecurringCount;
}

export async function getCategoryExpenseStats(userId: string): Promise<CategoryStat[]> {
  if (!userId) throw new Error('User ID is required.');

  const [catsRes, expRes, recurringRaw, offlineQueue] = await Promise.all([
    supabase.from('categories').select('id, name').eq('user_id', userId).order('name'),
    supabase.from('expenses').select('id, amount, category_id').eq('user_id', userId),
    AsyncStorage.getItem(`${RECURRING_STORAGE_PREFIX}${userId}`),
    getOfflineExpenseQueue(userId),
  ]);

  if (catsRes.error) throw new Error(catsRes.error.message);
  if (expRes.error) throw new Error(expRes.error.message);

  const statsMap = new Map<string, { count: number; total: number; recurring: number }>();

  for (const exp of expRes.data || []) {
    const key = String(exp.category_id);
    const current = statsMap.get(key) || { count: 0, total: 0, recurring: 0 };
    current.count += 1;
    current.total += Number(exp.amount) || 0;
    statsMap.set(key, current);
  }

  for (const exp of offlineQueue) {
    const key = String(exp.category_id);
    const current = statsMap.get(key) || { count: 0, total: 0, recurring: 0 };
    current.count += 1;
    current.total += Number(exp.amount) || 0;
    statsMap.set(key, current);
  }

  if (recurringRaw) {
    try {
      const recurringList = JSON.parse(recurringRaw);
      if (Array.isArray(recurringList)) {
        for (const rec of recurringList) {
          const key = String(rec.category_id);
          const current = statsMap.get(key) || { count: 0, total: 0, recurring: 0 };
          current.recurring += 1;
          statsMap.set(key, current);
        }
      }
    } catch {
      // Ignore malformed local recurring data
    }
  }

  return (catsRes.data || []).map((cat: any) => {
    const entry = statsMap.get(String(cat.id)) || { count: 0, total: 0, recurring: 0 };
    return {
      id: cat.id,
      name: cat.name,
      expenseCount: entry.count,
      totalAmount: entry.total,
      recurringCount: entry.recurring,
    };
  });
}

export async function moveExpensesBetweenCategories(
  userId: string,
  fromCategoryId: string | number,
  toCategoryId: string | number,
  options: { updateRecurring?: boolean; deleteSourceCategory?: boolean } = {}
): Promise<{ movedExpenses: number; updatedRecurring: number; deletedSource: boolean }> {
  if (!userId) throw new Error('User ID is required.');
  if (String(fromCategoryId) === String(toCategoryId)) {
    throw new Error('Source and target categories must be different.');
  }

  const { data: userCategories, error: catError } = await supabase
    .from('categories')
    .select('id, name')
    .eq('user_id', userId);

  if (catError) throw new Error(catError.message);

  const fromCat = (userCategories || []).find((c: any) => String(c.id) === String(fromCategoryId));
  const toCat = (userCategories || []).find((c: any) => String(c.id) === String(toCategoryId));

  if (!fromCat) throw new Error('Source category not found.');
  if (!toCat) throw new Error('Target category not found.');

  const { data: movedRows, error: moveError } = await supabase
    .from('expenses')
    .update({ category_id: toCat.id })
    .eq('user_id', userId)
    .eq('category_id', fromCat.id)
    .select('id');

  if (moveError) throw new Error(moveError.message);

  let updatedRecurring = 0;
  if (options.updateRecurring !== false) {
    updatedRecurring = await updateLocalCategoryReferences(
      userId,
      [fromCat.id],
      toCat.id,
      toCat.name
    );
  }

  let deletedSource = false;
  if (options.deleteSourceCategory) {
    const offlineQueue = await getOfflineExpenseQueue(userId);
    const hasOfflineRef = offlineQueue.some((e: any) => String(e.category_id) === String(fromCat.id));

    const { data: remaining, error: remErr } = await supabase
      .from('expenses')
      .select('id')
      .eq('user_id', userId)
      .eq('category_id', fromCat.id)
      .limit(1);

    if (remErr) throw new Error(remErr.message);
    if ((!remaining || remaining.length === 0) && !hasOfflineRef) {
      const { error: delErr } = await supabase
        .from('categories')
        .delete()
        .eq('id', fromCat.id)
        .eq('user_id', userId);
      if (delErr) throw new Error(delErr.message);
      deletedSource = true;
    }
  }

  await fetchAndSaveCategories();

  return {
    movedExpenses: movedRows ? movedRows.length : 0,
    updatedRecurring,
    deletedSource,
  };
}

export async function mergeCategories(
  userId: string,
  sourceCategoryIds: (string | number)[],
  target: { existingCategoryId?: string | number; newCategoryName?: string }
): Promise<{
  targetCategory: { id: string | number; name: string };
  mergedCategoryCount: number;
  movedExpenses: number;
  updatedRecurring: number;
}> {
  if (!userId) throw new Error('User ID is required.');

  const uniqueSourceIds = Array.from(new Set(sourceCategoryIds.map((id) => String(id))));
  if (uniqueSourceIds.length === 0) {
    throw new Error('Select at least one category to merge.');
  }

  const { data: userCategories, error: catError } = await supabase
    .from('categories')
    .select('id, name')
    .eq('user_id', userId);

  if (catError) throw new Error(catError.message);
  const allCats = userCategories || [];

  let targetCat: { id: string | number; name: string } | undefined;

  if (target.existingCategoryId !== undefined && target.existingCategoryId !== null) {
    targetCat = allCats.find((c: any) => String(c.id) === String(target.existingCategoryId));
    if (!targetCat) throw new Error('Target category not found.');
  } else if (target.newCategoryName !== undefined) {
    const trimmed = target.newCategoryName.trim();
    if (!trimmed) throw new Error('New category name cannot be empty.');
    if (trimmed.length > 20) {
      throw new Error('Category name must be 20 characters or fewer.');
    }

    // Reuse case-insensitive match if it already exists to prevent duplicate names
    const existingMatch = allCats.find(
      (c: any) => c.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (existingMatch) {
      targetCat = existingMatch;
    } else {
      const { data: created, error: createErr } = await supabase
        .from('categories')
        .insert([{ name: trimmed, user_id: userId }])
        .select('id, name')
        .single();
      if (createErr) throw new Error(createErr.message);
      targetCat = created;
    }
  } else {
    throw new Error('Specify an existing target category or a new category name.');
  }

  if (!targetCat) throw new Error('Unable to resolve target category.');

  const sourcesToRemove = allCats.filter(
    (c: any) => uniqueSourceIds.includes(String(c.id)) && String(c.id) !== String(targetCat!.id)
  );

  if (sourcesToRemove.length === 0) {
    throw new Error('Select at least one category different from the target category.');
  }

  const removeIds = sourcesToRemove.map((c: any) => c.id);

  const { data: movedRows, error: moveErr } = await supabase
    .from('expenses')
    .update({ category_id: targetCat.id })
    .eq('user_id', userId)
    .in('category_id', removeIds)
    .select('id');

  if (moveErr) throw new Error(moveErr.message);

  const updatedRecurring = await updateLocalCategoryReferences(
    userId,
    removeIds,
    targetCat.id,
    targetCat.name
  );

  const { error: delErr } = await supabase
    .from('categories')
    .delete()
    .eq('user_id', userId)
    .in('id', removeIds);

  if (delErr) throw new Error(delErr.message);

  await fetchAndSaveCategories();

  return {
    targetCategory: targetCat,
    mergedCategoryCount: removeIds.length,
    movedExpenses: movedRows ? movedRows.length : 0,
    updatedRecurring,
  };
}

export async function cleanupUnusedCategories(
  userId: string
): Promise<{ deletedCount: number; deletedNames: string[] }> {
  if (!userId) throw new Error('User ID is required.');

  const stats = await getCategoryExpenseStats(userId);

  // Also protect categories referenced by offline unsynced expenses
  const offlineCatIds = new Set<string>();
  try {
    const queue = await getOfflineExpenseQueue(userId);
    queue.forEach((e: any) => {
      if (e.category_id !== undefined && e.category_id !== null) {
        offlineCatIds.add(String(e.category_id));
      }
    });
    const localRaw = await getValueFor('expense');
    if (localRaw) {
      const parsed = JSON.parse(localRaw);
      if (Array.isArray(parsed)) {
        parsed.forEach((e: any) => {
          if (e.category_id !== undefined && e.category_id !== null) {
            offlineCatIds.add(String(e.category_id));
          }
        });
      }
    }
  } catch {
    // Ignore parse errors
  }

  const unused = stats.filter(
    (c) => c.expenseCount === 0 && c.recurringCount === 0 && !offlineCatIds.has(String(c.id))
  );

  if (unused.length === 0) {
    return { deletedCount: 0, deletedNames: [] };
  }

  const unusedIds = unused.map((c) => c.id);
  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('user_id', userId)
    .in('id', unusedIds);

  if (error) throw new Error(error.message);

  await fetchAndSaveCategories();

  return {
    deletedCount: unused.length,
    deletedNames: unused.map((c) => c.name),
  };
}

export async function getPaymentMethodStats(userId: string): Promise<PaymentMethodStat[]> {
  if (!userId) throw new Error('User ID is required.');

  const { data, error } = await supabase
    .from('expenses')
    .select('expense_method, amount')
    .eq('user_id', userId);

  if (error) throw new Error(error.message);

  const map = new Map<string, { count: number; total: number }>();
  for (const row of data || []) {
    const method = row.expense_method && String(row.expense_method).trim()
      ? String(row.expense_method).trim()
      : 'Unspecified';
    const current = map.get(method) || { count: 0, total: 0 };
    current.count += 1;
    current.total += Number(row.amount) || 0;
    map.set(method, current);
  }

  return Array.from(map.entries())
    .map(([method, val]) => ({
      method,
      count: val.count,
      totalAmount: val.total,
    }))
    .sort((a, b) => b.count - a.count);
}

export async function bulkUpdatePaymentMethod(
  userId: string,
  fromMethod: string,
  toMethod: string
): Promise<{ updatedCount: number }> {
  if (!userId) throw new Error('User ID is required.');
  const trimmedTarget = toMethod.trim();
  if (!trimmedTarget) throw new Error('Target payment method cannot be empty.');
  if (fromMethod === trimmedTarget) {
    throw new Error('Source and target payment methods must be different.');
  }

  let query = supabase
    .from('expenses')
    .update({ expense_method: trimmedTarget })
    .eq('user_id', userId);

  if (fromMethod === 'Unspecified') {
    query = query.or('expense_method.is.null,expense_method.eq.');
  } else {
    query = query.eq('expense_method', fromMethod);
  }

  const { data, error } = await query.select('id');
  if (error) throw new Error(error.message);

  return { updatedCount: data ? data.length : 0 };
}

export async function findDuplicateExpenses(userId: string): Promise<DuplicateExpenseGroup[]> {
  if (!userId) throw new Error('User ID is required.');

  const { data, error } = await supabase
    .from('expenses')
    .select('id, amount, expense_date, expense_method, description, category_id, category:categories(name)')
    .eq('user_id', userId)
    .order('expense_date', { ascending: false });

  if (error) throw new Error(error.message);

  const groups = new Map<string, DuplicateExpenseGroup>();

  for (const row of data || []) {
    const isoDate = String(row.expense_date || '').split('T')[0];
    const amt = Number(row.amount) || 0;
    const key = `${isoDate}|${row.category_id}|${amt.toFixed(2)}`;
    const catName = (row.category as any)?.name || 'Unknown';

    const existing: DuplicateExpenseGroup = groups.get(key) || {
      key,
      date: isoDate,
      categoryName: catName,
      amount: amt,
      items: [],
    };
    existing.items.push({
      id: row.id,
      amount: amt,
      expense_date: row.expense_date,
      expense_method: row.expense_method,
      description: row.description,
    });
    groups.set(key, existing);
  }

  return Array.from(groups.values()).filter((g) => g.items.length > 1);
}

export async function deleteExpensesByIds(
  userId: string,
  expenseIds: (string | number)[]
): Promise<{ deletedCount: number }> {
  if (!userId) throw new Error('User ID is required.');
  if (!expenseIds || expenseIds.length === 0) return { deletedCount: 0 };

  const { data, error } = await supabase
    .from('expenses')
    .delete()
    .eq('user_id', userId)
    .in('id', expenseIds)
    .select('id');

  if (error) throw new Error(error.message);

  return { deletedCount: data ? data.length : 0 };
}
