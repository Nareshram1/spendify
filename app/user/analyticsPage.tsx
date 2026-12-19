import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, ScrollView, RefreshControl, TouchableOpacity, Modal, ActivityIndicator, Alert } from 'react-native';
import { fetchUserExpenses } from '@/utils/database';
import { supabase } from '@/utils/supabaseClient';
import TopBar from '../components/TopBar';
import DatePickerModal from '../components/DatePickerModal';
import ChartDisplay from '../components/ChartDisplay';
import { CategoryDetail } from '../components/CategoryBreakdownChart';
import DateNavigation from '../components/DateNavigation';
import CustomDate from '../components/CustomDates';
import { Ionicons } from '@expo/vector-icons';
interface AnalyticsPageProp {
  userID: string;
  refreshTrigger: boolean;
}

interface GroupedData {
  [key: string]: {
    [category: string]: number;
  };
}

interface AIInsight {
  userId: string;
  dateRange: { start: string; end: string };
  insights: {
    totalSpent: number;
    numberOfTransactions: number;
    averageTransactionValue: number;
    topCategories: Array<{ name: string; total: number }>;
    mostFrequentExpenseMethod: string;
    highestSingleExpense: {
      category: string;
      amount: number;
      date: string;
      method: string;
    } | null;
    daysInRange: number;
    uniqueDaysWithSpending: number;
    daysWithExpenses: Array<[string, number]>;
  };
}

const AnalyticsPage: React.FC<AnalyticsPageProp> = ({ userID, refreshTrigger }) => {
  const [selectOptions, setSelectOptions] = useState<string>('day');
  const [chartType, setChartType] = useState<'pie' | 'line'>('pie');
  const [data, setData] = useState<any>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const istOffset = 5.5 * 60 * 60000;
    return new Date(new Date().getTime() + istOffset).toISOString().split('T')[0].replaceAll('-', '/');
  });
  const [openModal, setOpenModal] = useState(false);
  const [isPieData, setIsPieData] = useState(false);
  
  // AI Insights states
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [aiInsights, setAiInsights] = useState<AIInsight | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (userID) {
      fetchData(selectOptions, selectedDate);
    } else {
      console.log('Invalid userID:', userID);
    }
  }, [userID, selectOptions, selectedDate,refreshTrigger]);

  const fetchData = async (period: string, date: string, isRefresh = false) => {
    if (!userID) {
      console.warn('userID is empty or invalid.');
      return;
    }

    isRefresh ? setRefreshing(true) : setLoading(true);

    try {
      const { start, end } = getDateRangeForAPI();
      const data = await fetchUserExpenses(userID, start, end);

      if (data) {
        const formattedData = formatData(data, period, date);
        setData(formattedData);
        const hasDynamics = formattedData.dynamicsData.some((p: any) => p.amount > 0);
        setIsPieData(formattedData.pieData.length > 0 || hasDynamics);
      } else {
        console.warn('No data returned from the query.');
        setData({ pieData: [], totalSum: 0, dynamicsData: [], categoryDetails: {} });
        setIsPieData(false);
      }
    } catch (error) {
      console.error('Error fetching expenses:', error);
    } finally {
      isRefresh ? setRefreshing(false) : setLoading(false);
    }
  };

  // AI Insights API call with auth header + local fallback
  const buildLocalInsights = async (dateRange: { start: string; end: string }): Promise<AIInsight> => {
    const rows = (await fetchUserExpenses(userID, dateRange.start, dateRange.end)) || [];
    const totalSpent = rows.reduce((s: number, r: any) => s + (parseFloat(r.amount) || 0), 0);
    const numberOfTransactions = rows.length;
    const averageTransactionValue = numberOfTransactions > 0 ? totalSpent / numberOfTransactions : 0;

    const catMap: Record<string, number> = {};
    const methodMap: Record<string, number> = {};
    const dayMap: Record<string, number> = {};
    let highest: AIInsight['insights']['highestSingleExpense'] = null;

    rows.forEach((r: any) => {
      const amt = parseFloat(r.amount) || 0;
      const cat = r.category?.name || 'Uncategorized';
      const method = (r.expense_method && String(r.expense_method).trim()) || 'Unspecified';
      const day = String(r.expense_date || '').split('T')[0];

      catMap[cat] = (catMap[cat] || 0) + amt;
      methodMap[method] = (methodMap[method] || 0) + 1;
      if (day) dayMap[day] = (dayMap[day] || 0) + amt;

      if (!highest || amt > highest.amount) {
        highest = { category: cat, amount: amt, date: r.expense_date, method };
      }
    });

    const topCategories = Object.entries(catMap)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([name, total]) => ({ name, total }));

    const mostFrequentExpenseMethod =
      Object.entries(methodMap).sort(([, a], [, b]) => b - a)[0]?.[0] || 'N/A';

    const startMs = new Date(dateRange.start).getTime();
    const endMs = new Date(dateRange.end).getTime();
    const daysInRange = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);

    return {
      userId: userID,
      dateRange,
      insights: {
        totalSpent,
        numberOfTransactions,
        averageTransactionValue,
        topCategories,
        mostFrequentExpenseMethod,
        highestSingleExpense: highest,
        daysInRange,
        uniqueDaysWithSpending: Object.keys(dayMap).length,
        daysWithExpenses: Object.entries(dayMap),
      },
    };
  };

  const fetchAIInsights = async () => {
    setAiLoading(true);
    const dateRange = getDateRangeForAPI();
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const response = await fetch('https://spendify-hub.vercel.app/api/expenseInsights', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          userId: userID,
          startDate: dateRange.start,
          endDate: dateRange.end,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const insightsData: AIInsight = await response.json();
      setAiInsights(insightsData);
      setAiModalVisible(true);
    } catch (error) {
      console.warn('Remote AI insights unavailable, computing locally:', error);
      try {
        const localInsights = await buildLocalInsights(dateRange);
        setAiInsights(localInsights);
        setAiModalVisible(true);
      } catch (localErr) {
        console.error('Error computing local insights:', localErr);
        Alert.alert('Error', 'Failed to load insights. Please try again.');
      }
    } finally {
      setAiLoading(false);
    }
  };

  // Get date range based on current selection
  const getDateRangeForAPI = () => {
    const currentDate = new Date(selectedDate.replace(/\//g, '-'));
    let startDate: string;
    let endDate: string;

    switch (selectOptions) {
      case 'day':
        startDate = endDate = currentDate.toISOString().split('T')[0];
        break;
      case 'week':
        const startOfWeek = new Date(currentDate);
        startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        startDate = startOfWeek.toISOString().split('T')[0];
        endDate = endOfWeek.toISOString().split('T')[0];
        break;
      case 'month':
        const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
        const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
        startDate = startOfMonth.toISOString().split('T')[0];
        endDate = endOfMonth.toISOString().split('T')[0];
        break;
      case 'year':
        const startOfYear = new Date(currentDate.getFullYear(), 0, 1);
        const endOfYear = new Date(currentDate.getFullYear(), 11, 31);
        startDate = startOfYear.toISOString().split('T')[0];
        endDate = endOfYear.toISOString().split('T')[0];
        break;
      default:
        startDate = endDate = currentDate.toISOString().split('T')[0];
    }

    return { start: startDate, end: endDate };
  };

  // Format AI insights into natural language
  const formatInsightsText = (insights: AIInsight) => {
    if (!insights?.insights) return '';

    const { insights: data } = insights;
    const dateRange = `${new Date(insights.dateRange.start).toLocaleDateString()} to ${new Date(insights.dateRange.end).toLocaleDateString()}`;
    
    let text = `📊 Expense Insights for ${dateRange}\n\n`;
    
    // Check if there's no spending data
    if (data.totalSpent === 0 || data.numberOfTransactions === 0) {
      text += `🎉 No Expenses Found!\n\n`;
      text += `• Total amount spent: ₹0.00\n`;
      text += `• Number of transactions: 0\n`;
      text += `• Days in range: ${data.daysInRange}\n`;
      text += `• Days with spending: 0\n\n`;
      text += `💡 Good News:\n`;
      text += `• You had no expenses during this period\n`;
      text += `• This might indicate excellent spending control\n`;
      text += `• Or perhaps you're tracking expenses in a different period\n\n`;
      text += `📅 Suggestion:\n`;
      text += `• Try selecting a different date range to see your spending patterns\n`;
      text += `• Consider if all your expenses are being recorded properly\n`;
      return text;
    }
    
    text += `💰 Overall Spending Summary:\n`;
    text += `• Total amount spent: ₹${data.totalSpent.toFixed(2)}\n`;
    text += `• Number of transactions: ${data.numberOfTransactions}\n`;
    text += `• Average transaction value: ₹${data.averageTransactionValue.toFixed(2)}\n`;
    text += `• You spent money on ${data.uniqueDaysWithSpending} out of ${data.daysInRange} days\n\n`;

    // Handle top categories
    if (data.topCategories && data.topCategories.length > 0) {
      text += `🏆 Top Spending Categories:\n`;
      data.topCategories.forEach((category, index) => {
        const percentage = data.totalSpent > 0 ? ((category.total / data.totalSpent) * 100).toFixed(1) : '0.0';
        text += `${index + 1}. ${category.name}: ₹${category.total.toFixed(2)} (${percentage}%)\n`;
      });
    } else {
      text += `🏆 Top Spending Categories:\n`;
      text += `• No category data available\n`;
    }

    text += `\n💳 Payment Method:\n`;
    text += `• Most used payment method: ${data.mostFrequentExpenseMethod || 'N/A'}\n\n`;

    // Handle highest single expense (can be null)
    if (data.highestSingleExpense && data.highestSingleExpense.category) {
      text += `🎯 Highest Single Expense:\n`;
      text += `• Category: ${data.highestSingleExpense.category}\n`;
      text += `• Amount: ₹${data.highestSingleExpense.amount.toFixed(2)}\n`;
      text += `• Date: ${new Date(data.highestSingleExpense.date).toLocaleDateString()}\n`;
      text += `• Method: ${data.highestSingleExpense.method}\n\n`;
    } else {
      text += `🎯 Highest Single Expense:\n`;
      text += `• No single expense data available\n\n`;
    }

    // Add spending pattern analysis
    const spendingRate = data.daysInRange > 0 ? (data.uniqueDaysWithSpending / data.daysInRange * 100).toFixed(1) : '0.0';
    text += `📈 Spending Pattern:\n`;
    text += `• You had expenses on ${spendingRate}% of days in this period\n`;
    
    if (parseFloat(spendingRate) > 70) {
      text += `• High spending frequency - consider tracking daily expenses more closely\n`;
    } else if (parseFloat(spendingRate) < 30) {
      text += `• Low spending frequency - good control over daily expenses\n`;
    } else {
      text += `• Moderate spending frequency - balanced expense pattern\n`;
    }

    return text;
  };

  const onRefresh = React.useCallback(() => {
    fetchData(selectOptions, selectedDate, true);
  }, [selectOptions, selectedDate, userID]);

  const getFilteredAndFormattedLabels = (labels: string[], period: string): string[] => {
    if (labels.length === 0) return [];

    let interval = 1;

    if (period === 'day' && labels.length > 7) {
      interval = Math.ceil(labels.length / 5);
    } else if (period === 'month' && labels.length > 12) {
      interval = Math.ceil(labels.length / 6);
    } else if (period === 'year' && labels.length > 5) {
      interval = Math.ceil(labels.length / 4);
    }

    return labels.map((label, index) => {
      if (index % interval === 0) {
        const date = new Date(label);
        switch (period) {
          case 'day':
            return `${date.getDate()}/${date.getMonth() + 1}`;
          case 'week':
            return `${date.getDate()}/${date.getMonth() + 1}`;
          case 'month':
            return `${date.toLocaleString('en-US', { month: 'short' })} ${date.getFullYear().toString().slice(2)}`;
          case 'year':
            return date.getFullYear().toString();
          default:
            return label;
        }
      }
      return "";
    });
  };

  const formatData = (expenses: any[], period: string, selectedDate: string) => {
    const groupedData: GroupedData = {};

    expenses.forEach((expense) => {
      const expenseDate = new Date(expense.expense_date);
      let key: string;

      switch (period) {
        case 'day':
          key = expenseDate.toISOString().split('T')[0];
          break;
        case 'week':
          const startOfWeek = new Date(expenseDate);
          startOfWeek.setDate(expenseDate.getDate() - expenseDate.getDay());
          key = startOfWeek.toISOString().split('T')[0];
          break;
        case 'month':
          key = `${expenseDate.getFullYear()}-${(expenseDate.getMonth() + 1).toString().padStart(2, '0')}`;
          break;
        case 'year':
          key = `${expenseDate.getFullYear()}`;
          break;
        default:
          key = expenseDate.toISOString().split('T')[0];
      }

      const category = expense.category?.name || 'Uncategorized';

      if (!groupedData[key]) {
        groupedData[key] = {};
      }

      if (!groupedData[key][category]) {
        groupedData[key][category] = 0;
      }

      groupedData[key][category] += parseFloat(expense.amount);
    });

    // Build clean, non-cluttered time-series buckets for Spending Dynamics
    const dailyTotals: { [isoDate: string]: number } = {};
    expenses.forEach((expense) => {
      const isoDay = String(expense.expense_date).split('T')[0];
      dailyTotals[isoDay] = (dailyTotals[isoDay] || 0) + (parseFloat(expense.amount) || 0);
    });

    const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const selectedIso = selectedDate.replace(/\//g, '-');
    const selectedDateObj = new Date(selectedIso);

    const dynamicsData: { label: string; fullLabel: string; amount: number; isSelected?: boolean }[] = [];

    if (period === 'day') {
      const dayExpenses = expenses
        .filter((e) => String(e.expense_date || '').split('T')[0] === selectedIso)
        .map((e) => ({
          amount: parseFloat(e.amount) || 0,
          category: e.category?.name || 'Uncategorized',
          method: (e.expense_method && String(e.expense_method).trim()) || '',
          description: (e.description && String(e.description).trim()) || '',
        }))
        .sort((a, b) => b.amount - a.amount);

      const MAX_BARS = 7;
      const top = dayExpenses.slice(0, MAX_BARS - (dayExpenses.length > MAX_BARS ? 1 : 0));
      top.forEach((item, idx) => {
        const shortCat = item.category.length > 6 ? `${item.category.slice(0, 5)}…` : item.category;
        const details = [item.description, item.method].filter(Boolean).join(' · ');
        dynamicsData.push({
          label: shortCat,
          fullLabel: details ? `${item.category} (${details})` : `${item.category} #${idx + 1}`,
          amount: item.amount,
          isSelected: idx === 0,
        });
      });

      if (dayExpenses.length > MAX_BARS) {
        const rest = dayExpenses.slice(MAX_BARS - 1);
        const restSum = rest.reduce((s, r) => s + r.amount, 0);
        dynamicsData.push({
          label: 'Other',
          fullLabel: `${rest.length} smaller expenses`,
          amount: restSum,
        });
      }
    } else if (period === 'week') {
      const weekStart = new Date(selectedDateObj);
      weekStart.setDate(selectedDateObj.getDate() - selectedDateObj.getDay());
      for (let i = 0; i < 7; i++) {
        const d = new Date(weekStart);
        d.setDate(weekStart.getDate() + i);
        const iso = d.toISOString().split('T')[0];
        dynamicsData.push({
          label: DAY_NAMES[i],
          fullLabel: `${DAY_NAMES[i]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`,
          amount: dailyTotals[iso] || 0,
          isSelected: iso === selectedIso,
        });
      }
    } else if (period === 'month') {
      const year = selectedDateObj.getFullYear();
      const month = selectedDateObj.getMonth();
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const weekRanges = [
        [1, 7],
        [8, 14],
        [15, 21],
        [22, 28],
        ...(daysInMonth > 28 ? [[29, daysInMonth]] : []),
      ];
      weekRanges.forEach(([startDay, endDay], idx) => {
        let sum = 0;
        for (let day = startDay; day <= endDay; day++) {
          const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          sum += dailyTotals[iso] || 0;
        }
        dynamicsData.push({
          label: `Wk ${idx + 1}`,
          fullLabel: `${MONTH_NAMES[month]} ${startDay}–${endDay}`,
          amount: sum,
        });
      });
    } else if (period === 'year') {
      const year = selectedDateObj.getFullYear();
      for (let m = 0; m < 12; m++) {
        const prefix = `${year}-${String(m + 1).padStart(2, '0')}`;
        let sum = 0;
        Object.entries(dailyTotals).forEach(([iso, amt]) => {
          if (iso.startsWith(prefix)) sum += amt;
        });
        dynamicsData.push({
          label: MONTH_NAMES[m].charAt(0),
          fullLabel: `${MONTH_NAMES[m]} ${year}`,
          amount: sum,
        });
      }
    }

    const formattedSelectedDate = (() => {
      if (period === 'day' || period === 'week') {
        return selectedDate.replace(/\//g, '-');
      } else if (period === 'month') {
        return `${selectedDate.split('/')[0]}-${selectedDate.split('/')[1]}`;
      } else if (period === 'year') {
        return selectedDate.split('/')[0];
      }
      return selectedDate;
    })();

    let pieData: { name: string; amount: number; color: string; legendFontColor: string; legendFontSize: number; }[] = [];
    let totalSumForPie = 0;

    if (period === 'week') {
      const weekStart = new Date(formattedSelectedDate);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);

      const aggregatedData: { [category: string]: number } = {};
      Object.keys(groupedData).forEach((dateKey) => {
        const currentDate = new Date(dateKey);
        if (currentDate >= weekStart && currentDate <= weekEnd) {
          Object.entries(groupedData[dateKey]).forEach(([category, amount]) => {
            if (!aggregatedData[category]) {
              aggregatedData[category] = 0;
            }
            aggregatedData[category] += amount;
          });
        }
      });

      pieData = Object.keys(aggregatedData).map((category) => ({
        name: category,
        amount: aggregatedData[category],
        color: getRandomColor(),
        legendFontColor: '#7F7F7F',
        legendFontSize: 15,
      }));
      totalSumForPie = Object.values(aggregatedData).reduce((a, b) => a + b, 0);

    } else {
      const selectedData = groupedData[formattedSelectedDate] || {};
      pieData = Object.entries(selectedData)
        .sort(([, amountA], [, amountB]) => amountB - amountA)
        .map(([category, amount]) => ({
          name: category,
          amount,
          color: getRandomColor(),
          legendFontColor: '#7F7F7F',
          legendFontSize: 15,
        }));
      totalSumForPie = Object.values(selectedData).reduce((a, b) => a + b, 0);
    }

    // Build per-category granularity details for expandable rows
    const periodExpenses = expenses.filter((e) => {
      const iso = String(e.expense_date || '').split('T')[0];
      if (period === 'day') return iso === selectedIso;
      if (period === 'week') {
        const weekStart = new Date(selectedIso);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        const d = new Date(iso);
        return d >= weekStart && d <= weekEnd;
      }
      if (period === 'month') {
        return iso.startsWith(`${selectedDate.split('/')[0]}-${selectedDate.split('/')[1]}`);
      }
      if (period === 'year') {
        return iso.startsWith(`${selectedDate.split('/')[0]}-`);
      }
      return true;
    });

    const categoryDetails: Record<string, CategoryDetail> = {};
    const detailBuckets: Record<
      string,
      {
        count: number;
        total: number;
        methods: Record<string, { amount: number; count: number }>;
        items: { label: string; amount: number; method: string; date: string }[];
      }
    > = {};

    periodExpenses.forEach((e) => {
      const cat = e.category?.name || 'Uncategorized';
      const amt = parseFloat(e.amount) || 0;
      const method = (e.expense_method && String(e.expense_method).trim()) || 'Unspecified';
      const desc = (e.description && String(e.description).trim()) || '';
      const iso = String(e.expense_date || '').split('T')[0];

      if (!detailBuckets[cat]) {
        detailBuckets[cat] = { count: 0, total: 0, methods: {}, items: [] };
      }
      const b = detailBuckets[cat];
      b.count += 1;
      b.total += amt;
      if (!b.methods[method]) b.methods[method] = { amount: 0, count: 0 };
      b.methods[method].amount += amt;
      b.methods[method].count += 1;
      b.items.push({
        label: desc || `${method} · ${iso}`,
        amount: amt,
        method,
        date: iso,
      });
    });

    Object.entries(detailBuckets).forEach(([cat, b]) => {
      categoryDetails[cat] = {
        count: b.count,
        avg: b.count > 0 ? b.total / b.count : 0,
        methods: Object.entries(b.methods)
          .map(([method, val]) => ({ method, amount: val.amount, count: val.count }))
          .sort((a, c) => c.amount - a.amount),
        topItems: b.items.sort((a, c) => c.amount - a.amount).slice(0, 3),
      };
    });

    return {
      pieData,
      totalSum: totalSumForPie,
      dynamicsData,
      categoryDetails,
    };
  };

  const usedColors = new Set();

  const getRandomColor = () => {
    const colors = [
      '#FF66D4', '#FEAE65', '#E6F690', '#AADEA7', '#64C2A6', '#2D87BB',
      '#fd7f6f', '#7eb0d5', '#b2e061', '#bd7ebe', '#ffb55a', '#ffee65',
      '#beb9db', '#fdcce5', '#8bd3c7'
    ];

    const availableColors = colors.filter(color => !usedColors.has(color));

    if (availableColors.length === 0) {
      usedColors.clear();
      availableColors.push(...colors);
    }

    const randomIndex = Math.floor(Math.random() * availableColors.length);
    const selectedColor = availableColors[randomIndex];
    usedColors.add(selectedColor);

    return selectedColor;
  };

  const handleDateChange = (selectedDate: string) => {
    setSelectedDate(selectedDate);
  };

  const handlePrevDay = () => {
    const currentDate = new Date(selectedDate.replace(/\//g, '-'));
    if (selectOptions === 'week') {
      currentDate.setDate(currentDate.getDate() - 7);
    } else if (selectOptions === 'month') {
      currentDate.setMonth(currentDate.getMonth() - 1);
    } else if (selectOptions === 'year') {
      currentDate.setFullYear(currentDate.getFullYear() - 1);
    } else {
      currentDate.setDate(currentDate.getDate() - 1);
    }
    const newDate = currentDate.toISOString().split('T')[0].replace(/-/g, '/');
    setSelectedDate(newDate);
  };

  const handleNextDay = () => {
    const currentDate = new Date(selectedDate.replace(/\//g, '-'));
    if (selectOptions === 'week') {
      currentDate.setDate(currentDate.getDate() + 7);
    } else if (selectOptions === 'month') {
      currentDate.setMonth(currentDate.getMonth() + 1);
    } else if (selectOptions === 'year') {
      currentDate.setFullYear(currentDate.getFullYear() + 1);
    } else {
      currentDate.setDate(currentDate.getDate() + 1);
    }
    const newDate = currentDate.toISOString().split('T')[0].replace(/-/g, '/');
    setSelectedDate(newDate);
  };

  return (
    <View style={styles.container}>
      <TopBar selectOptions={selectOptions} setSelectOptions={setSelectOptions} />
      <DatePickerModal
        openModal={openModal}
        setOpenModal={setOpenModal}
        selectedDate={selectedDate}
        handleDateChange={handleDateChange}
      />
      {
        selectOptions === 'custom' ?
          <CustomDate userID={userID} />
          :
          <ScrollView
            style={styles.scrollContainer}
            contentContainerStyle={styles.scrollContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={['#FEAE65']}
                tintColor="#FEAE65"
                title="Pull to refresh"
                titleColor="#FEAE65"
              />
            }
            showsVerticalScrollIndicator={false}
          >
            <ChartDisplay
              loading={loading}
              isPieData={isPieData}
              data={data}
              selectOptions={selectOptions}
              chartType={chartType}
              setChartType={setChartType}
            />
            <DateNavigation
              handlePrevDay={handlePrevDay}
              handleNextDay={handleNextDay}
              selectedDate={selectedDate}
              setOpenModal={setOpenModal}
            />
          </ScrollView>
      }

      {/* AI Insights Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={aiModalVisible}
        onRequestClose={() => setAiModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>AI Insights</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setAiModalVisible(false)}
              >
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
              {aiInsights?.insights ? (
                <View style={styles.insightCardsWrap}>
                  <Text style={styles.insightRangeLabel}>
                    {new Date(aiInsights.dateRange.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} –{' '}
                    {new Date(aiInsights.dateRange.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </Text>

                  {aiInsights.insights.numberOfTransactions === 0 ? (
                    <View style={styles.insightCard}>
                      <Text style={styles.insightCardTitle}>No Expenses Recorded</Text>
                      <Text style={styles.insightCardSub}>
                        Zero transactions in this {selectOptions}. Try switching the date or period.
                      </Text>
                    </View>
                  ) : (
                    <>
                      {/* KPI Strip */}
                      <View style={styles.insightKpiRow}>
                        <View style={styles.insightKpiCard}>
                          <Text style={styles.insightKpiLabel}>TOTAL SPENT</Text>
                          <Text style={styles.insightKpiValue}>
                            ₹{Math.round(aiInsights.insights.totalSpent).toLocaleString('en-IN')}
                          </Text>
                        </View>
                        <View style={styles.insightKpiCard}>
                          <Text style={styles.insightKpiLabel}>AVG / TXN</Text>
                          <Text style={styles.insightKpiValue}>
                            ₹{Math.round(aiInsights.insights.averageTransactionValue).toLocaleString('en-IN')}
                          </Text>
                        </View>
                        <View style={styles.insightKpiCard}>
                          <Text style={styles.insightKpiLabel}>TXNS</Text>
                          <Text style={styles.insightKpiValue}>
                            {aiInsights.insights.numberOfTransactions}
                          </Text>
                        </View>
                      </View>

                      {/* Top Categories */}
                      {aiInsights.insights.topCategories?.length > 0 && (
                        <View style={styles.insightCard}>
                          <Text style={styles.insightCardTitle}>Top Categories</Text>
                          {aiInsights.insights.topCategories.map((cat, idx) => {
                            const pct =
                              aiInsights.insights.totalSpent > 0
                                ? (cat.total / aiInsights.insights.totalSpent) * 100
                                : 0;
                            return (
                              <View key={`${cat.name}-${idx}`} style={styles.insightCatRow}>
                                <View style={styles.insightCatTop}>
                                  <Text style={styles.insightCatName}>
                                    {idx + 1}. {cat.name}
                                  </Text>
                                  <Text style={styles.insightCatAmt}>
                                    ₹{Math.round(cat.total).toLocaleString('en-IN')} ({pct.toFixed(0)}%)
                                  </Text>
                                </View>
                                <View style={styles.insightBarTrack}>
                                  <View style={[styles.insightBarFill, { width: `${Math.max(pct, 3)}%` }]} />
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )}

                      {/* Highlights */}
                      <View style={styles.insightCard}>
                        <Text style={styles.insightCardTitle}>Highlights</Text>
                        <View style={styles.insightMetaRow}>
                          <Text style={styles.insightMetaLabel}>Top Payment Method</Text>
                          <Text style={styles.insightMetaVal}>
                            {aiInsights.insights.mostFrequentExpenseMethod || 'N/A'}
                          </Text>
                        </View>
                        <View style={styles.insightMetaRow}>
                          <Text style={styles.insightMetaLabel}>Active Spend Days</Text>
                          <Text style={styles.insightMetaVal}>
                            {aiInsights.insights.uniqueDaysWithSpending} / {aiInsights.insights.daysInRange} days
                          </Text>
                        </View>
                        {aiInsights.insights.highestSingleExpense && (
                          <View style={styles.insightMetaRow}>
                            <Text style={styles.insightMetaLabel}>Highest Single Spend</Text>
                            <Text style={styles.insightMetaVal}>
                              ₹{Math.round(aiInsights.insights.highestSingleExpense.amount).toLocaleString('en-IN')} ({aiInsights.insights.highestSingleExpense.category})
                            </Text>
                          </View>
                        )}
                      </View>
                    </>
                  )}
                </View>
              ) : (
                <Text style={styles.noDataText}>No insights available</Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default AnalyticsPage;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#171223',
    padding: 10,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  floatingButton: {
    position: 'absolute',
    bottom: 100,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0ac7b8',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  aiButtonText: {
    fontSize: 24,
    // color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: '#1E1B2E',
    borderRadius: 20,
    paddingBottom:15,
    width: '90%',
    maxHeight: '80%',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 20,
    },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2640',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  closeButton: {
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: '#FF6B6B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalContent: {
    padding: 20,
    maxHeight: 400,
  },
  insightsText: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 25,
    fontFamily: 'InterSemiBold',
  },
  noDataText: {
    color: '#888',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 20,
  },
  insightCardsWrap: {
    gap: 12,
    paddingBottom: 16,
  },
  insightRangeLabel: {
    color: '#A7A2C2',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
    textAlign: 'center',
  },
  insightKpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  insightKpiCard: {
    flex: 1,
    backgroundColor: '#27223B',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  insightKpiLabel: {
    color: '#9E99B8',
    fontSize: 10,
    fontFamily: 'InterSemiBold',
    letterSpacing: 0.6,
  },
  insightKpiValue: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: 'InterBold',
    marginTop: 4,
  },
  insightCard: {
    backgroundColor: '#27223B',
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  insightCardTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  insightCardSub: {
    color: '#A7A2C2',
    fontSize: 13,
    lineHeight: 19,
  },
  insightCatRow: {
    gap: 5,
  },
  insightCatTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  insightCatName: {
    color: '#EAE6FF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  insightCatAmt: {
    color: '#0ac7b8',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  insightBarTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#362F50',
    overflow: 'hidden',
  },
  insightBarFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#0ac7b8',
  },
  insightMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#342D4D',
  },
  insightMetaLabel: {
    color: '#A7A2C2',
    fontSize: 13,
  },
  insightMetaVal: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    flexShrink: 1,
    textAlign: 'right',
    marginLeft: 10,
  },
});