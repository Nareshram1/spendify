import { useEffect, useRef, useState, useCallback } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { expenseDateKey } from '@/utils/expenseDates';

interface UseActiveDateOptions {
  /** Use 'slash' for YYYY/MM/DD format (analytics page), default 'dash' (YYYY-MM-DD). */
  format?: 'dash' | 'slash';
  /** Called whenever the app resumes or crosses midnight onto a new calendar day. */
  onDayChange?: (newToday: string) => void;
}

const formatKey = (key: string, format: 'dash' | 'slash') =>
  format === 'slash' ? key.replaceAll('-', '/') : key;

/**
 * Manages the current calendar day (IST) and a selected date that automatically
 * rolls forward when the app stays open in the background past midnight.
 *
 * If the user manually picks a historical date, that selection is preserved until
 * they tap "Today" or pick today again.
 */
export function useActiveDate(options: UseActiveDateOptions = {}) {
  const { format = 'dash', onDayChange } = options;
  const onDayChangeRef = useRef(onDayChange);
  onDayChangeRef.current = onDayChange;

  const [todayKey, setTodayKey] = useState<string>(() => expenseDateKey());
  const [selectedDate, setSelectedDateState] = useState<string>(() =>
    formatKey(expenseDateKey(), format)
  );

  const todayRef = useRef(todayKey);
  todayRef.current = todayKey;

  const isFollowingTodayRef = useRef(true);

  const setSelectedDate = useCallback(
    (next: string) => {
      const normalized = expenseDateKey(next);
      isFollowingTodayRef.current = normalized === todayRef.current;
      setSelectedDateState(formatKey(normalized, format));
    },
    [format]
  );

  const jumpToToday = useCallback(() => {
    const current = expenseDateKey();
    todayRef.current = current;
    setTodayKey(current);
    isFollowingTodayRef.current = true;
    setSelectedDateState(formatKey(current, format));
  }, [format]);

  const checkDayRollover = useCallback(() => {
    const current = expenseDateKey();
    if (current !== todayRef.current) {
      todayRef.current = current;
      setTodayKey(current);
      if (isFollowingTodayRef.current) {
        setSelectedDateState(formatKey(current, format));
      }
      onDayChangeRef.current?.(current);
    }
  }, [format]);

  useEffect(() => {
    const handleAppStateChange = (state: AppStateStatus) => {
      if (state === 'active') {
        checkDayRollover();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    // Also guard against the app staying open in foreground across midnight.
    const interval = setInterval(checkDayRollover, 60_000);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [checkDayRollover]);

  const isToday = expenseDateKey(selectedDate) === todayKey;

  return {
    todayKey,
    selectedDate,
    setSelectedDate,
    jumpToToday,
    isToday,
    checkDayRollover,
  };
}

export default useActiveDate;
