import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ExpenseService, UserService, getCategoriesForUser, isDeviceOnline, queueWidgetExpense, syncLocalExpenses } from './database';
import { getValueFor } from './secureStore';

const widget = Platform.OS === 'android' ? NativeModules.SpendifyExpenseWidgets : null;
let work: Promise<void> = Promise.resolve();

export function refreshExpenseWidgets(userId: string): Promise<void> {
  if (!widget || !userId) return Promise.resolve();
  const task = work.then(async () => {
    if (await getValueFor('user_id') !== userId) return;
    const raw = await widget.pending(userId);
    const pending = JSON.parse(raw) as any[];
    for (const entry of pending) {
      await queueWidgetExpense(entry, entry._widgetId);
      await widget.acknowledge(entry._widgetId);
    }
    if (pending.length) {
      await syncLocalExpenses();
      DeviceEventEmitter.emit('SpendifyWidgetExpensesImported');
    }
    const categories = await getCategoriesForUser(userId);
    const date = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const cacheKey = 'widget_summary_' + userId;
    const cached = await AsyncStorage.getItem(cacheKey);
    const old = cached ? JSON.parse(cached) : {};
    const [daily, month] = await Promise.all([
      ExpenseService.fetchExpensesForDate(userId, date),
      ExpenseService.fetchTotalExpenseForMonth(userId),
    ]);
    const online = await isDeviceOnline();
    const budget = online ? await UserService.getUserBudget(userId) : Number(old.budget || 0);
    const summary = { date, today: daily.total, month, budget };
    await AsyncStorage.setItem(cacheKey, JSON.stringify(summary));
    if (await getValueFor('user_id') !== userId) return;
    await widget.configure(userId, JSON.stringify(categories.map(({ id, name }: any) => ({ id, name }))), JSON.stringify(summary));
  });
  work = task.catch((error) => { console.warn('Could not refresh Spendify widgets', error); });
  return work;
}

export function clearExpenseWidgets(): Promise<void> {
  if (!widget) return Promise.resolve();
  const task = work.then(() => widget.clear());
  work = task.catch((error) => { console.warn('Could not clear Spendify widgets', error); });
  return work;
}
