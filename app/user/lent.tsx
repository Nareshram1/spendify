import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Keyboard,
  Pressable,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  fetchTransactions as fetchTransactionsFromDB,
  addTransaction as addTransactionToDB,
  deleteTransaction as deleteTransactionFromDB,
  updateTransactionAmount as updateTransactionAmountDB,
  fetchTransactionHistory,
  addTransactionHistoryEntry,
  type TransactionHistoryEntry,
} from '../../utils/database';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedPrimitives';

interface Transaction {
  id: number;
  amount: number;
  person_name: string;
  date: string;
  user_id?: string;
  description?: string;
}

interface HistoryEntry {
  id: string;
  transactionId: number;
  personName: string;
  action: 'added' | 'repaid' | 'settled';
  delta: number;
  balanceAfter: number;
  note?: string;
  timestamp: string;
}

interface LendingsAndBorrowingsPageProp {
  userID: string;
}

const mapHistoryRow = (row: TransactionHistoryEntry): HistoryEntry => ({
  id: String(row.id),
  transactionId: row.transaction_id,
  personName: row.person_name,
  action: row.action,
  delta: Number(row.delta),
  balanceAfter: Number(row.balance_after),
  note: row.note || undefined,
  timestamp: row.created_at,
});

const LendingsAndBorrowingsPage: React.FC<LendingsAndBorrowingsPageProp> = ({ userID }) => {
  const { palette } = useStyleTheme();
  const styles = getStyles(palette);

  const [amount, setAmount] = useState<string>('');
  const [personName, setPersonName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [type, setType] = useState<'lending' | 'borrowing'>('lending');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [historyMap, setHistoryMap] = useState<Record<string, HistoryEntry[]>>({});
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [isModalVisible, setIsModalVisible] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isAddingTransaction, setIsAddingTransaction] = useState<boolean>(false);

  // Adjust balance modal state (Add and Deduct)
  const [adjustTarget, setAdjustTarget] = useState<Transaction | null>(null);
  const [adjustMode, setAdjustMode] = useState<'add' | 'subtract'>('add');
  const [adjustAmount, setAdjustAmount] = useState<string>('');
  const [adjustNote, setAdjustNote] = useState<string>('');
  const [isAdjusting, setIsAdjusting] = useState<boolean>(false);

  // Per-person history modal state
  const [historyPerson, setHistoryPerson] = useState<Transaction | null>(null);

  const loadHistory = useCallback(async () => {
    if (!userID) return;
    try {
      const rows = await fetchTransactionHistory(userID, type);
      const grouped: Record<string, HistoryEntry[]> = {};
      for (const row of rows) {
        const key = String(row.transaction_id);
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(mapHistoryRow(row));
      }
      setHistoryMap(grouped);
    } catch (err) {
      console.warn('Error loading transaction history from Supabase:', err);
      setHistoryMap({});
    }
  }, [type, userID]);

  const appendHistory = useCallback(
    async (entry: Omit<HistoryEntry, 'id'>) => {
      if (!userID) return;
      try {
        const inserted = await addTransactionHistoryEntry({
          user_id: userID,
          transaction_id: entry.transactionId,
          type,
          person_name: entry.personName,
          action: entry.action,
          delta: entry.delta,
          balance_after: entry.balanceAfter,
          note: entry.note || null,
          created_at: entry.timestamp,
        });
        const mapped = mapHistoryRow(inserted);
        const key = String(entry.transactionId);
        setHistoryMap((prev) => ({
          ...prev,
          [key]: [mapped, ...(prev[key] || [])],
        }));
      } catch (err) {
        console.warn('Error saving transaction history to Supabase:', err);
      }
    },
    [type, userID]
  );

  const fetchTransactions = useCallback(
    async (showLoader = true) => {
      if (!userID) return;
      try {
        if (showLoader) setIsLoading(true);
        const [data] = await Promise.all([
          fetchTransactionsFromDB(userID, type),
          loadHistory(),
        ]);
        setTransactions(data);
      } catch (error) {
        console.error('Error fetching transactions:', error);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [loadHistory, type, userID]
  );

  useEffect(() => {
    fetchTransactions();
  }, [type, userID, fetchTransactions]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    fetchTransactions(false);
  }, [fetchTransactions]);

  const handleTypeChange = (newType: 'lending' | 'borrowing') => {
    if (newType !== type) {
      setType(newType);
      setSearchQuery('');
      setHistoryPerson(null);
      setIsLoading(true);
    }
  };

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (t) =>
        t.person_name.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q)
    );
  }, [searchQuery, transactions]);

  const getHistoryForTransaction = useCallback(
    (txn: Transaction): HistoryEntry[] => {
      const recorded = historyMap[String(txn.id)];
      if (recorded && recorded.length > 0) return recorded;
      // Synthesize initial entry for legacy records created before history tracking
      return [
        {
          id: `init_${txn.id}`,
          transactionId: txn.id,
          personName: txn.person_name,
          action: 'added',
          delta: txn.amount,
          balanceAfter: txn.amount,
          note: txn.description,
          timestamp: txn.date || new Date().toISOString(),
        },
      ];
    },
    [historyMap]
  );

  const validateInput = (): boolean => {
    if (!amount.trim()) {
      Alert.alert('Validation Error', 'Please enter an amount');
      return false;
    }
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      Alert.alert('Validation Error', 'Please enter a valid positive amount');
      return false;
    }
    if (!personName.trim()) {
      Alert.alert('Validation Error', "Please enter person's name");
      return false;
    }
    return true;
  };

  const addTransaction = async () => {
    if (!validateInput()) return;
    try {
      setIsAddingTransaction(true);
      Keyboard.dismiss();

      const amt = parseFloat(amount);
      const name = personName.trim();
      const desc = description.trim() || undefined;
      const created = await addTransactionToDB(userID, type, {
        amount: amt,
        person_name: name,
        description: desc,
      });

      if (created?.id) {
        await appendHistory({
          transactionId: created.id,
          personName: name,
          action: 'added',
          delta: amt,
          balanceAfter: amt,
          note: desc,
          timestamp: created.date || new Date().toISOString(),
        });
      }

      setAmount('');
      setPersonName('');
      setDescription('');
      setIsModalVisible(false);
      await fetchTransactions(false);
    } catch (error) {
      console.error('Error adding transaction:', error);
      Alert.alert('Error', 'Failed to add transaction.');
    } finally {
      setIsAddingTransaction(false);
    }
  };

  const deleteTransaction = async (transactionId: number, name: string) => {
    Alert.alert(
      'Confirm Delete',
      `Are you sure you want to delete the record with ${name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTransactionFromDB(type, transactionId);
              setTransactions((prev) => prev.filter((t) => t.id !== transactionId));
              if (historyPerson?.id === transactionId) setHistoryPerson(null);
            } catch (error) {
              console.error('Error deleting transaction:', error);
              Alert.alert('Error', 'Failed to delete transaction');
            }
          },
        },
      ]
    );
  };

  const settleTransaction = async (txn: Transaction) => {
    Alert.alert(
      'Mark as Settled',
      `Mark ₹${txn.amount.toFixed(2)} with ${txn.person_name} as settled?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Settled ✓',
          onPress: async () => {
            try {
              await appendHistory({
                transactionId: txn.id,
                personName: txn.person_name,
                action: 'settled',
                delta: -txn.amount,
                balanceAfter: 0,
                note: 'Marked as settled',
                timestamp: new Date().toISOString(),
              });
              await deleteTransactionFromDB(type, txn.id);
              setTransactions((prev) => prev.filter((t) => t.id !== txn.id));
              if (historyPerson?.id === txn.id) setHistoryPerson(null);
            } catch (error) {
              console.error('Error settling transaction:', error);
              Alert.alert('Error', 'Failed to settle transaction');
            }
          },
        },
      ]
    );
  };

  const handleAdjustBalance = async () => {
    if (!adjustTarget) return;
    const val = parseFloat(adjustAmount);
    if (isNaN(val) || val <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid positive amount.');
      return;
    }

    const noteText = adjustNote.trim() || undefined;

    if (adjustMode === 'subtract') {
      if (val > adjustTarget.amount) {
        Alert.alert(
          'Invalid Amount',
          `Cannot deduct ₹${val.toFixed(2)} because the current balance is only ₹${adjustTarget.amount.toFixed(2)}.`
        );
        return;
      }

      if (val === adjustTarget.amount) {
        Alert.alert(
          'Settle Transaction',
          `Deducting ₹${val.toFixed(2)} brings the balance to ₹0. Mark as settled?`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Settle ✓',
              onPress: async () => {
                try {
                  setIsAdjusting(true);
                  await appendHistory({
                    transactionId: adjustTarget.id,
                    personName: adjustTarget.person_name,
                    action: 'settled',
                    delta: -val,
                    balanceAfter: 0,
                    note: noteText || 'Paid in full',
                    timestamp: new Date().toISOString(),
                  });
                  await deleteTransactionFromDB(type, adjustTarget.id);
                  setTransactions((prev) => prev.filter((t) => t.id !== adjustTarget.id));
                  if (historyPerson?.id === adjustTarget.id) setHistoryPerson(null);
                  setAdjustTarget(null);
                  setAdjustAmount('');
                  setAdjustNote('');
                } catch (error) {
                  console.error('Error settling transaction:', error);
                  Alert.alert('Error', 'Failed to settle transaction.');
                } finally {
                  setIsAdjusting(false);
                }
              },
            },
          ]
        );
        return;
      }
    }

    const newAmount =
      adjustMode === 'add' ? adjustTarget.amount + val : adjustTarget.amount - val;
    const now = new Date().toISOString();

    try {
      setIsAdjusting(true);
      await updateTransactionAmountDB(type, adjustTarget.id, newAmount);
      await appendHistory({
        transactionId: adjustTarget.id,
        personName: adjustTarget.person_name,
        action: adjustMode === 'add' ? 'added' : 'repaid',
        delta: adjustMode === 'add' ? val : -val,
        balanceAfter: newAmount,
        note: noteText,
        timestamp: now,
      });

      setTransactions((prev) =>
        prev.map((t) => (t.id === adjustTarget.id ? { ...t, amount: newAmount, date: now } : t))
      );
      if (historyPerson?.id === adjustTarget.id) {
        setHistoryPerson((prev) => (prev ? { ...prev, amount: newAmount, date: now } : null));
      }
      setAdjustTarget(null);
      setAdjustAmount('');
      setAdjustNote('');
    } catch (error) {
      console.error('Error updating transaction:', error);
      Alert.alert('Error', 'Failed to update transaction.');
    } finally {
      setIsAdjusting(false);
    }
  };

  const formatDateTime = (dateString: string): string => {
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return dateString;
      const datePart = date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const timePart = date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      return `${datePart} · ${timePart}`;
    } catch {
      return dateString;
    }
  };

  const totalAmount = useMemo(
    () => filteredTransactions.reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions]
  );

  const openAdjustModal = (item: Transaction, mode: 'add' | 'subtract' = 'add') => {
    setAdjustTarget(item);
    setAdjustMode(mode);
    setAdjustAmount('');
    setAdjustNote('');
  };

  const renderTransactionItem = ({ item, index }: { item: Transaction; index: number }) => {
    const historyCount = getHistoryForTransaction(item).length;
    const isLending = type === 'lending';
    const amountColor = isLending ? palette.positive : palette.danger;

    return (
      <AnimatedEntrance index={index} delayMs={35} offsetY={8}>
        <TouchableOpacity
          style={styles.transactionCard}
          onPress={() => setHistoryPerson(item)}
          activeOpacity={0.76}
        >
          <View style={[styles.avatarCircle, { backgroundColor: palette.accentSoft }]}>
            <Text style={[styles.avatarText, { color: palette.accent }]}>
              {(item.person_name || '?').charAt(0).toUpperCase()}
            </Text>
          </View>

          <View style={styles.transactionInfo}>
            <Text style={styles.personName} numberOfLines={1}>
              {item.person_name}
            </Text>
            {item.description ? (
              <Text style={styles.descriptionText} numberOfLines={1}>
                {item.description}
              </Text>
            ) : null}
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={11.5} color={palette.textMuted} />
              <Text style={styles.dateText}>{formatDateTime(item.date)}</Text>
              {historyCount > 1 && (
                <View style={[styles.historyBadge, { backgroundColor: palette.surfaceElevated }]}>
                  <Text style={[styles.historyBadgeText, { color: palette.textSecondary }]}>
                    {historyCount} events
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.rightCol}>
            <Text style={[styles.amountText, { color: amountColor }]}>
              {isLending ? '+' : '-'}₹{item.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </Text>
            <View style={styles.actionButtonsRow}>
              <TouchableOpacity
                style={[styles.miniIconBtn, { backgroundColor: palette.surfaceElevated }]}
                onPress={() => openAdjustModal(item, 'subtract')}
                hitSlop={6}
              >
                <Ionicons name="swap-vertical-outline" size={14} color={palette.accent} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.miniIconBtn, { backgroundColor: palette.positiveSoft }]}
                onPress={() => settleTransaction(item)}
                hitSlop={6}
              >
                <Ionicons name="checkmark" size={14} color={palette.positive} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.miniIconBtn, { backgroundColor: palette.dangerSoft }]}
                onPress={() => deleteTransaction(item.id, item.person_name)}
                hitSlop={6}
              >
                <Ionicons name="trash-outline" size={13.5} color={palette.danger} />
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </AnimatedEntrance>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyListContainer}>
      <View style={[styles.emptyIconCircle, { backgroundColor: palette.surface }]}>
        <Ionicons
          name={searchQuery.trim() ? 'search-outline' : type === 'lending' ? 'cash-outline' : 'card-outline'}
          size={34}
          color={palette.textMuted}
        />
      </View>
      <Text style={styles.emptyListText}>
        {searchQuery.trim()
          ? `No match for "${searchQuery.trim()}"`
          : `No ${type === 'lending' ? 'lending' : 'borrowing'} records yet`}
      </Text>
      <Text style={styles.emptyListSubtext}>
        {searchQuery.trim()
          ? 'Try searching a different person name.'
          : 'Tap the button below to add your first entry.'}
      </Text>
    </View>
  );

  const selectedHistory = historyPerson ? getHistoryForTransaction(historyPerson) : [];

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <Text style={styles.headerTitle}>
        {type === 'lending' ? 'Money You Lent' : 'Money You Borrowed'}
      </Text>

      {/* Lend / Borrow Segmented Control */}
      <View style={styles.toggleContainer}>
        <TouchableOpacity
          style={[styles.toggleButton, type === 'lending' && styles.activeToggleButton]}
          onPress={() => handleTypeChange('lending')}
        >
          <Text style={[styles.toggleButtonText, type === 'lending' && styles.activeToggleButtonText]}>
            Lend
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleButton, type === 'borrowing' && styles.activeToggleButton]}
          onPress={() => handleTypeChange('borrowing')}
        >
          <Text style={[styles.toggleButtonText, type === 'borrowing' && styles.activeToggleButtonText]}>
            Borrow
          </Text>
        </TouchableOpacity>
      </View>

      {/* Person Name Search Bar */}
      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color={palette.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search person name..."
          placeholderTextColor={palette.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={17} color={palette.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Total Summary */}
      {filteredTransactions.length > 0 && (
        <View style={styles.summaryContainer}>
          <View>
            <Text style={styles.summaryLabel}>
              {searchQuery.trim() ? 'Matching total' : `Total ${type === 'lending' ? 'Lent' : 'Borrowed'}`}
            </Text>
            <Text style={styles.summaryCount}>
              {filteredTransactions.length} {filteredTransactions.length === 1 ? 'person' : 'people'} · Tap any row for history
            </Text>
          </View>
          <Text style={[styles.summaryAmount, { color: type === 'lending' ? palette.positive : palette.danger }]}>
            ₹{totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </Text>
        </View>
      )}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={palette.accent} />
          <Text style={styles.loadingText}>Loading records...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredTransactions}
          renderItem={renderTransactionItem}
          keyExtractor={(item) => item.id.toString()}
          ListEmptyComponent={renderEmptyState}
          contentContainerStyle={styles.flatListContainer}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              colors={[palette.accent]}
              tintColor={palette.accent}
              progressBackgroundColor={palette.surface}
            />
          }
        />
      )}

      <AnimatedPressable
        style={styles.addTransactionButton}
        onPress={() => setIsModalVisible(true)}
        scaleTo={0.96}
      >
        <Ionicons name="add-circle-outline" size={20} color={palette.onAccent} />
        <Text style={styles.addTransactionButtonText}>
          Add {type === 'lending' ? 'Lending' : 'Borrowing'}
        </Text>
      </AnimatedPressable>

      {/* Per-Person Transaction History Modal */}
      <Modal
        visible={historyPerson !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setHistoryPerson(null)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setHistoryPerson(null)} />
          <View style={styles.historySheet}>
            <View style={styles.sheetHandle} />

            {historyPerson && (
              <>
                <View style={styles.historyHeader}>
                  <View style={styles.historyHeaderLeft}>
                    <View style={[styles.avatarCircleLg, { backgroundColor: palette.accentSoft }]}>
                      <Text style={[styles.avatarTextLg, { color: palette.accent }]}>
                        {historyPerson.person_name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyTitle} numberOfLines={1}>
                        {historyPerson.person_name}
                      </Text>
                      <Text style={styles.historySub}>
                        Balance: ₹{historyPerson.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    onPress={() => setHistoryPerson(null)}
                    style={styles.closeIconCircle}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={18} color={palette.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* Quick Add / Repay Actions */}
                <View style={styles.historyQuickActions}>
                  <TouchableOpacity
                    style={[styles.quickActionBtn, { backgroundColor: palette.accentSoft }]}
                    onPress={() => openAdjustModal(historyPerson, 'add')}
                  >
                    <Ionicons name="add" size={16} color={palette.accent} />
                    <Text style={[styles.quickActionText, { color: palette.accent }]}>
                      {type === 'lending' ? 'Give More' : 'Borrow More'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.quickActionBtn, { backgroundColor: palette.positiveSoft }]}
                    onPress={() => openAdjustModal(historyPerson, 'subtract')}
                  >
                    <Ionicons name="remove" size={16} color={palette.positive} />
                    <Text style={[styles.quickActionText, { color: palette.positive }]}>
                      {type === 'lending' ? 'Got Back' : 'Paid Back'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.timelineHeading}>Activity History</Text>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.timelineList}
                >
                  {selectedHistory.map((entry, idx) => {
                    const isAdd = entry.action === 'added';
                    const isSettled = entry.action === 'settled';
                    const color = isAdd
                      ? type === 'lending'
                        ? palette.positive
                        : palette.danger
                      : isSettled
                        ? palette.accent
                        : palette.positive;
                    const softBg = isAdd
                      ? type === 'lending'
                        ? palette.positiveSoft
                        : palette.dangerSoft
                      : isSettled
                        ? palette.accentSoft
                        : palette.positiveSoft;
                    const label = isAdd
                      ? type === 'lending'
                        ? 'Gave money'
                        : 'Borrowed money'
                      : isSettled
                        ? 'Settled'
                        : type === 'lending'
                          ? 'Received back'
                          : 'Paid back';

                    return (
                      <View key={entry.id} style={styles.timelineRow}>
                        <View style={styles.timelineRail}>
                          <View style={[styles.timelineDot, { backgroundColor: softBg }]}>
                            <Ionicons
                              name={
                                isAdd ? 'arrow-up' : isSettled ? 'checkmark' : 'arrow-down'
                              }
                              size={13}
                              color={color}
                            />
                          </View>
                          {idx < selectedHistory.length - 1 && (
                            <View style={[styles.timelineLine, { backgroundColor: palette.separator }]} />
                          )}
                        </View>

                        <View style={styles.timelineCard}>
                          <View style={styles.timelineTop}>
                            <Text style={styles.timelineLabel}>{label}</Text>
                            <Text style={[styles.timelineDelta, { color }]}>
                              {entry.delta >= 0 ? '+' : '-'}₹
                              {Math.abs(entry.delta).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </Text>
                          </View>
                          {entry.note ? (
                            <Text style={styles.timelineNote}>{entry.note}</Text>
                          ) : null}
                          <View style={styles.timelineMeta}>
                            <Text style={styles.timelineDate}>{formatDateTime(entry.timestamp)}</Text>
                            <Text style={styles.timelineBalance}>
                              Bal: ₹{entry.balanceAfter.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Adjust Balance Modal (Add & Repay with Note) */}
      <Modal
        visible={adjustTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAdjustTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {adjustMode === 'add' ? 'Add to' : 'Deduct from'} {adjustTarget?.person_name}
            </Text>
            <Text style={styles.currentBalanceLabel}>
              Current Balance: ₹{adjustTarget?.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </Text>

            <View style={styles.adjustModeSwitcher}>
              <TouchableOpacity
                style={[styles.adjustModeBtn, adjustMode === 'add' && { backgroundColor: palette.accent }]}
                onPress={() => setAdjustMode('add')}
              >
                <Ionicons
                  name="add"
                  size={16}
                  color={adjustMode === 'add' ? palette.onAccent : palette.textSecondary}
                />
                <Text
                  style={[
                    styles.adjustModeBtnText,
                    { color: adjustMode === 'add' ? palette.onAccent : palette.textSecondary },
                  ]}
                >
                  {type === 'lending' ? 'Gave More' : 'Borrowed More'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.adjustModeBtn,
                  adjustMode === 'subtract' && { backgroundColor: palette.positive },
                ]}
                onPress={() => setAdjustMode('subtract')}
              >
                <Ionicons
                  name="remove"
                  size={16}
                  color={adjustMode === 'subtract' ? '#FFFFFF' : palette.textSecondary}
                />
                <Text
                  style={[
                    styles.adjustModeBtnText,
                    { color: adjustMode === 'subtract' ? '#FFFFFF' : palette.textSecondary },
                  ]}
                >
                  {type === 'lending' ? 'Got Back' : 'Paid Back'}
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.inputField}
              placeholder="Amount (₹)"
              placeholderTextColor={palette.textMuted}
              keyboardType="decimal-pad"
              value={adjustAmount}
              onChangeText={setAdjustAmount}
              autoFocus
            />

            <TextInput
              style={styles.inputField}
              placeholder="Note (e.g. UPI payback, dinner)"
              placeholderTextColor={palette.textMuted}
              value={adjustNote}
              onChangeText={setAdjustNote}
              maxLength={80}
            />

            {parseFloat(adjustAmount) > 0 && adjustTarget && (
              <Text style={styles.newBalancePreview}>
                New Balance: ₹
                {(adjustMode === 'add'
                  ? adjustTarget.amount + parseFloat(adjustAmount)
                  : Math.max(0, adjustTarget.amount - parseFloat(adjustAmount))
                ).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </Text>
            )}

            <View style={styles.modalButtonContainer}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setAdjustTarget(null)}
                disabled={isAdjusting}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  { backgroundColor: adjustMode === 'add' ? palette.accent : palette.positive },
                ]}
                onPress={handleAdjustBalance}
                disabled={isAdjusting}
              >
                {isAdjusting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalButtonText}>
                    {adjustMode === 'add' ? 'Save' : 'Record'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add New Transaction Modal */}
      <Modal
        visible={isModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {type === 'lending' ? 'Add Lending' : 'Add Borrowing'}
            </Text>

            <TextInput
              style={styles.inputField}
              placeholder="Amount (₹)"
              placeholderTextColor={palette.textMuted}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
              editable={!isAddingTransaction}
            />

            <TextInput
              style={styles.inputField}
              placeholder="Person's Name"
              placeholderTextColor={palette.textMuted}
              value={personName}
              onChangeText={setPersonName}
              editable={!isAddingTransaction}
            />

            <TextInput
              style={[styles.inputField, styles.descriptionInput]}
              placeholder="Note (optional)"
              placeholderTextColor={palette.textMuted}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              editable={!isAddingTransaction}
            />

            <View style={styles.modalButtonContainer}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setIsModalVisible(false)}
                disabled={isAddingTransaction}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: palette.accent }]}
                onPress={addTransaction}
                disabled={isAddingTransaction}
              >
                {isAddingTransaction ? (
                  <ActivityIndicator size="small" color={palette.onAccent} />
                ) : (
                  <Text style={styles.modalButtonText}>Add</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bg,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  headerTitle: {
    fontSize: 22,
    color: palette.textPrimary,
    fontFamily: 'InterBold',
    letterSpacing: -0.4,
    marginBottom: 14,
  },
  toggleContainer: {
    flexDirection: 'row',
    marginBottom: 12,
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  activeToggleButton: {
    backgroundColor: palette.accent,
  },
  toggleButtonText: {
    color: palette.textSecondary,
    fontFamily: 'InterSemiBold',
    fontSize: 13.5,
  },
  activeToggleButtonText: {
    color: palette.onAccent,
    fontFamily: 'InterBold',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.separator,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterRegular',
    padding: 0,
  },
  summaryContainer: {
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: palette.separator,
  },
  summaryLabel: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  summaryCount: {
    color: palette.textMuted,
    fontSize: 11,
    fontFamily: 'InterRegular',
    marginTop: 2,
  },
  summaryAmount: {
    fontSize: 22,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    color: palette.textSecondary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  flatListContainer: {
    paddingBottom: 18,
    flexGrow: 1,
  },
  transactionCard: {
    backgroundColor: palette.surface,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: palette.separator,
    gap: 12,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontFamily: 'InterBold',
  },
  avatarCircleLg: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTextLg: {
    fontSize: 18,
    fontFamily: 'InterBold',
  },
  transactionInfo: {
    flex: 1,
  },
  personName: {
    color: palette.textPrimary,
    fontSize: 15.5,
    fontFamily: 'InterBold',
  },
  descriptionText: {
    color: palette.textSecondary,
    fontSize: 12.5,
    fontFamily: 'InterRegular',
    marginTop: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 4,
    gap: 4,
  },
  dateText: {
    color: palette.textMuted,
    fontSize: 11,
    fontFamily: 'InterRegular',
  },
  historyBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
    marginLeft: 2,
  },
  historyBadgeText: {
    fontSize: 10,
    fontFamily: 'InterSemiBold',
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  amountText: {
    fontFamily: 'InterBold',
    fontSize: 15.5,
    fontVariant: ['tabular-nums'],
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniIconBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyListContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyListText: {
    color: palette.textPrimary,
    fontSize: 17,
    fontFamily: 'InterBold',
    textAlign: 'center',
  },
  emptyListSubtext: {
    color: palette.textSecondary,
    fontSize: 13.5,
    fontFamily: 'InterRegular',
    textAlign: 'center',
  },
  addTransactionButton: {
    backgroundColor: palette.accent,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 54,
    borderRadius: 999,
    marginTop: 6,
    marginBottom: 10,
    gap: 8,
  },
  addTransactionButtonText: {
    color: palette.onAccent,
    fontFamily: 'InterBold',
    fontSize: 15.5,
  },
  // History bottom sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: palette.surfaceOverlay,
    justifyContent: 'flex-end',
  },
  historySheet: {
    backgroundColor: palette.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '82%',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.textMuted,
    opacity: 0.35,
    alignSelf: 'center',
    marginBottom: 14,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 10,
  },
  historyHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  historyTitle: {
    fontSize: 19,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
  },
  historySub: {
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    color: palette.textSecondary,
    marginTop: 2,
  },
  closeIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyQuickActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  quickActionBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickActionText: {
    fontSize: 13.5,
    fontFamily: 'InterBold',
  },
  timelineHeading: {
    fontSize: 12.5,
    fontFamily: 'InterSemiBold',
    color: palette.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  timelineList: {
    paddingBottom: 12,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 12,
  },
  timelineRail: {
    alignItems: 'center',
    width: 28,
  },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineLine: {
    width: 2,
    flex: 1,
    minHeight: 16,
    marginVertical: 4,
  },
  timelineCard: {
    flex: 1,
    backgroundColor: palette.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.separator,
    padding: 12,
    marginBottom: 10,
  },
  timelineTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  timelineLabel: {
    fontSize: 14,
    fontFamily: 'InterBold',
    color: palette.textPrimary,
  },
  timelineDelta: {
    fontSize: 14.5,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  timelineNote: {
    fontSize: 12.5,
    fontFamily: 'InterRegular',
    color: palette.textSecondary,
    marginBottom: 5,
  },
  timelineMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  timelineDate: {
    fontSize: 11,
    fontFamily: 'InterRegular',
    color: palette.textMuted,
  },
  timelineBalance: {
    fontSize: 11.5,
    fontFamily: 'InterSemiBold',
    color: palette.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: palette.surfaceOverlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: palette.surface,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  modalTitle: {
    fontSize: 19,
    fontFamily: 'InterBold',
    marginBottom: 6,
    color: palette.textPrimary,
    textAlign: 'center',
  },
  currentBalanceLabel: {
    fontSize: 13.5,
    color: palette.textSecondary,
    fontFamily: 'InterSemiBold',
    textAlign: 'center',
    marginBottom: 14,
  },
  adjustModeSwitcher: {
    flexDirection: 'row',
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    padding: 3,
    marginBottom: 14,
    gap: 3,
  },
  adjustModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 9,
    gap: 4,
  },
  adjustModeBtnText: {
    fontSize: 12.5,
    fontFamily: 'InterBold',
  },
  inputField: {
    width: '100%',
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.separator,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    fontSize: 15,
    color: palette.textPrimary,
    fontFamily: 'InterRegular',
  },
  descriptionInput: {
    height: 80,
    textAlignVertical: 'top',
  },
  newBalancePreview: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    textAlign: 'center',
    marginBottom: 10,
  },
  modalButtonContainer: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 6,
  },
  modalButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: palette.surfaceElevated,
  },
  cancelButtonText: {
    fontFamily: 'InterSemiBold',
    color: palette.textPrimary,
    fontSize: 15,
  },
  modalButtonText: {
    fontFamily: 'InterBold',
    color: '#FFFFFF',
    fontSize: 15,
  },
}));

export default LendingsAndBorrowingsPage;
