import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Switch,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { getValueFor } from '../../utils/secureStore';
import {
  CategoryStat,
  PaymentMethodStat,
  DuplicateExpenseGroup,
  getCategoryExpenseStats,
  mergeCategories,
  moveExpensesBetweenCategories,
  cleanupUnusedCategories,
  getPaymentMethodStats,
  bulkUpdatePaymentMethod,
  findDuplicateExpenses,
  deleteExpensesByIds,
} from '../../utils/database';

type ToolTab = 'merge' | 'move' | 'cleanup' | 'payment' | 'duplicates';

const formatCurrency = (val: number) =>
  `₹${val.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function AdvancedToolsScreen() {
  const [userID, setUserID] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ToolTab>('merge');

  const [categoryStats, setCategoryStats] = useState<CategoryStat[]>([]);
  const [paymentStats, setPaymentStats] = useState<PaymentMethodStat[]>([]);

  // Merge state
  const [selectedMergeIds, setSelectedMergeIds] = useState<string[]>([]);
  const [mergeTargetMode, setMergeTargetMode] = useState<'existing' | 'new'>('existing');
  const [mergeTargetId, setMergeTargetId] = useState<string>('');
  const [mergeNewName, setMergeNewName] = useState<string>('');

  // Move state
  const [moveFromId, setMoveFromId] = useState<string>('');
  const [moveToId, setMoveToId] = useState<string>('');
  const [moveUpdateRecurring, setMoveUpdateRecurring] = useState<boolean>(true);
  const [moveDeleteSource, setMoveDeleteSource] = useState<boolean>(false);

  // Payment method normalize state
  const [payFrom, setPayFrom] = useState<string>('');
  const [payTo, setPayTo] = useState<string>('');

  // Duplicates state
  const [duplicates, setDuplicates] = useState<DuplicateExpenseGroup[] | null>(null);
  const [scanningDups, setScanningDups] = useState<boolean>(false);

  const loadAll = useCallback(async (uid: string) => {
    try {
      setLoading(true);
      const [cats, pays] = await Promise.all([
        getCategoryExpenseStats(uid),
        getPaymentMethodStats(uid),
      ]);
      setCategoryStats(cats);
      setPaymentStats(pays);
    } catch (err: any) {
      console.error('Failed to load advanced tools data:', err);
      Alert.alert('Error', err?.message || 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      const storedUserId = await getValueFor('user_id');
      if (!storedUserId) {
        router.replace('/login');
        return;
      }
      setUserID(storedUserId);
      await loadAll(storedUserId);
    };
    init();
  }, [loadAll]);

  const onRefresh = useCallback(async () => {
    if (!userID) return;
    setRefreshing(true);
    await loadAll(userID);
    setRefreshing(false);
  }, [userID, loadAll]);

  // ── Merge Helpers ──────────────────────────────────────────────────────────
  const toggleMergeSource = (id: string) => {
    setSelectedMergeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (mergeTargetId === id) {
      setMergeTargetId('');
    }
  };

  const handleMerge = () => {
    if (selectedMergeIds.length === 0) {
      Alert.alert('Select Categories', 'Choose at least one category to merge.');
      return;
    }

    if (mergeTargetMode === 'existing') {
      if (!mergeTargetId) {
        Alert.alert('Select Target', 'Choose the destination category to merge into.');
        return;
      }
    } else {
      const trimmed = mergeNewName.trim();
      if (!trimmed) {
        Alert.alert('Enter Name', 'Enter a name for the combined category.');
        return;
      }
      if (trimmed.length > 20) {
        Alert.alert('Name Too Long', 'Category name must be 20 characters or fewer.');
        return;
      }
      if (selectedMergeIds.length < 2) {
        Alert.alert(
          'Select More Categories',
          'Select at least 2 categories to club into a new category.'
        );
        return;
      }
    }

    const sources = categoryStats.filter((c) => selectedMergeIds.includes(String(c.id)));
    const totalExpenses = sources.reduce((sum, c) => sum + c.expenseCount, 0);
    const totalAmt = sources.reduce((sum, c) => sum + c.totalAmount, 0);
    const targetLabel =
      mergeTargetMode === 'existing'
        ? categoryStats.find((c) => String(c.id) === mergeTargetId)?.name || 'Target'
        : mergeNewName.trim();

    Alert.alert(
      'Confirm Category Merge',
      `Combine ${sources.length} ${sources.length === 1 ? 'category' : 'categories'} (${totalExpenses} expenses · ${formatCurrency(totalAmt)}) into "${targetLabel}"?\n\nMatching recurring expenses will also be updated, and merged source categories will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Merge',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusy(true);
              const res = await mergeCategories(
                userID,
                selectedMergeIds,
                mergeTargetMode === 'existing'
                  ? { existingCategoryId: mergeTargetId }
                  : { newCategoryName: mergeNewName.trim() }
              );
              setSelectedMergeIds([]);
              setMergeTargetId('');
              setMergeNewName('');
              await loadAll(userID);
              Alert.alert(
                'Categories Merged',
                `Merged ${res.mergedCategoryCount} categories and moved ${res.movedExpenses} expenses into "${res.targetCategory.name}".${
                  res.updatedRecurring > 0
                    ? ` Updated ${res.updatedRecurring} recurring rule(s).`
                    : ''
                }`
              );
            } catch (err: any) {
              Alert.alert('Merge Failed', err?.message || 'Could not merge categories.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  // ── Move Helpers ───────────────────────────────────────────────────────────
  const handleMove = () => {
    if (!moveFromId || !moveToId) {
      Alert.alert('Select Categories', 'Choose both source and target categories.');
      return;
    }
    if (moveFromId === moveToId) {
      Alert.alert('Invalid Selection', 'Source and target categories must be different.');
      return;
    }

    const fromCat = categoryStats.find((c) => String(c.id) === moveFromId);
    const toCat = categoryStats.find((c) => String(c.id) === moveToId);
    if (!fromCat || !toCat) return;

    if (fromCat.expenseCount === 0 && fromCat.recurringCount === 0 && !moveDeleteSource) {
      Alert.alert('Nothing to Move', `"${fromCat.name}" has 0 expenses and 0 recurring rules.`);
      return;
    }

    Alert.alert(
      'Confirm Move Expenses',
      `Move ${fromCat.expenseCount} expense(s) (${formatCurrency(fromCat.totalAmount)}) from "${fromCat.name}" to "${toCat.name}"?${
        moveDeleteSource ? `\n\n"${fromCat.name}" will be deleted afterwards.` : ''
      }`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Move',
          onPress: async () => {
            try {
              setBusy(true);
              const res = await moveExpensesBetweenCategories(userID, moveFromId, moveToId, {
                updateRecurring: moveUpdateRecurring,
                deleteSourceCategory: moveDeleteSource,
              });
              setMoveFromId('');
              setMoveToId('');
              await loadAll(userID);
              Alert.alert(
                'Expenses Moved',
                `Moved ${res.movedExpenses} expense(s) to "${toCat.name}".${
                  res.updatedRecurring > 0
                    ? ` Updated ${res.updatedRecurring} recurring rule(s).`
                    : ''
                }${res.deletedSource ? ` Deleted "${fromCat.name}".` : ''}`
              );
            } catch (err: any) {
              Alert.alert('Move Failed', err?.message || 'Could not move expenses.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  // ── Cleanup Helpers ────────────────────────────────────────────────────────
  const unusedCategories = categoryStats.filter(
    (c) => c.expenseCount === 0 && c.recurringCount === 0
  );

  const handleCleanupUnused = () => {
    if (unusedCategories.length === 0) {
      Alert.alert('All Clean', 'Every category has at least one expense or recurring rule.');
      return;
    }

    Alert.alert(
      'Delete Unused Categories',
      `Remove ${unusedCategories.length} empty ${
        unusedCategories.length === 1 ? 'category' : 'categories'
      }?\n\n${unusedCategories.map((c) => `• ${c.name}`).join('\n')}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusy(true);
              const res = await cleanupUnusedCategories(userID);
              await loadAll(userID);
              Alert.alert(
                'Cleanup Complete',
                `Removed ${res.deletedCount} unused ${
                  res.deletedCount === 1 ? 'category' : 'categories'
                }.`
              );
            } catch (err: any) {
              Alert.alert('Cleanup Failed', err?.message || 'Could not delete categories.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  // ── Payment Method Helpers ─────────────────────────────────────────────────
  const handlePaymentNormalize = () => {
    if (!payFrom) {
      Alert.alert('Select Source', 'Choose the payment method to replace.');
      return;
    }
    const target = payTo.trim();
    if (!target) {
      Alert.alert('Enter Target', 'Enter or select the target payment method.');
      return;
    }
    if (payFrom === target) {
      Alert.alert('Same Method', 'Source and target payment methods must be different.');
      return;
    }

    const stat = paymentStats.find((p) => p.method === payFrom);
    Alert.alert(
      'Confirm Payment Method Update',
      `Update ${stat?.count || 0} expense(s) from "${payFrom}" to "${target}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Update',
          onPress: async () => {
            try {
              setBusy(true);
              const res = await bulkUpdatePaymentMethod(userID, payFrom, target);
              setPayFrom('');
              setPayTo('');
              await loadAll(userID);
              Alert.alert(
                'Updated',
                `Updated ${res.updatedCount} expense(s) to "${target}".`
              );
            } catch (err: any) {
              Alert.alert('Update Failed', err?.message || 'Could not update payment methods.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  // ── Duplicate Finder Helpers ───────────────────────────────────────────────
  const handleScanDuplicates = async () => {
    try {
      setScanningDups(true);
      const found = await findDuplicateExpenses(userID);
      setDuplicates(found);
    } catch (err: any) {
      Alert.alert('Scan Failed', err?.message || 'Could not scan for duplicates.');
    } finally {
      setScanningDups(false);
    }
  };

  const handleDeleteDuplicateItem = (group: DuplicateExpenseGroup, expenseId: string | number) => {
    Alert.alert(
      'Delete Duplicate',
      `Delete this ₹${group.amount} "${group.categoryName}" entry on ${group.date}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setBusy(true);
              await deleteExpensesByIds(userID, [expenseId]);
              await handleScanDuplicates();
              await loadAll(userID);
            } catch (err: any) {
              Alert.alert('Delete Failed', err?.message || 'Could not delete expense.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const tabs: { key: ToolTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'merge', label: 'Club / Merge', icon: 'git-merge-outline' },
    { key: 'move', label: 'Move', icon: 'swap-horizontal-outline' },
    { key: 'cleanup', label: 'Cleanup', icon: 'trash-outline' },
    { key: 'payment', label: 'Methods', icon: 'card-outline' },
    { key: 'duplicates', label: 'Duplicates', icon: 'copy-outline' },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Advanced Tools (Beta)</Text>
          <Text style={styles.headerSubtitle}>Manage categories & clean up expenses</Text>
        </View>
      </View>

      {/* Tool Selector Tabs */}
      <View style={styles.tabsWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Ionicons
                  name={tab.icon}
                  size={16}
                  color={active ? '#FFFFFF' : '#A7A2C2'}
                />
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0ac7b8" />
          <Text style={styles.loadingText}>Loading your categories & expenses...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#0ac7b8"
              colors={['#0ac7b8']}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* 1. MERGE CATEGORIES */}
          {activeTab === 'merge' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Club / Merge Categories</Text>
              <Text style={styles.cardDesc}>
                Select categories to combine into one. All expenses and recurring rules will be moved automatically.
              </Text>

              <Text style={styles.sectionLabel}>1. Select categories to merge ({selectedMergeIds.length} selected)</Text>
              <View style={styles.chipList}>
                {categoryStats.map((cat) => {
                  const idStr = String(cat.id);
                  const selected = selectedMergeIds.includes(idStr);
                  return (
                    <TouchableOpacity
                      key={idStr}
                      style={[styles.selectRow, selected && styles.selectRowActive]}
                      onPress={() => toggleMergeSource(idStr)}
                    >
                      <View style={styles.rowLeft}>
                        <Ionicons
                          name={selected ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={selected ? '#0ac7b8' : '#8D87A8'}
                        />
                        <Text style={styles.rowName}>{cat.name}</Text>
                      </View>
                      <Text style={styles.rowMeta}>
                        {cat.expenseCount} exp · {formatCurrency(cat.totalAmount)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.sectionLabel}>2. Merge destination</Text>
              <View style={styles.modeToggleRow}>
                <TouchableOpacity
                  style={[styles.modeBtn, mergeTargetMode === 'existing' && styles.modeBtnActive]}
                  onPress={() => setMergeTargetMode('existing')}
                >
                  <Text style={styles.modeBtnText}>Existing Category</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, mergeTargetMode === 'new' && styles.modeBtnActive]}
                  onPress={() => setMergeTargetMode('new')}
                >
                  <Text style={styles.modeBtnText}>New Category</Text>
                </TouchableOpacity>
              </View>

              {mergeTargetMode === 'existing' ? (
                <View style={styles.targetChipsWrap}>
                  {categoryStats
                    .filter((c) => !selectedMergeIds.includes(String(c.id)))
                    .map((cat) => {
                      const idStr = String(cat.id);
                      const active = mergeTargetId === idStr;
                      return (
                        <TouchableOpacity
                          key={idStr}
                          style={[styles.pillChip, active && styles.pillChipActive]}
                          onPress={() => setMergeTargetId(idStr)}
                        >
                          <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
                            {cat.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </View>
              ) : (
                <TextInput
                  style={styles.input}
                  placeholder="Enter new category name (max 20 chars)"
                  placeholderTextColor="#7E7899"
                  value={mergeNewName}
                  maxLength={20}
                  onChangeText={setMergeNewName}
                />
              )}

              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.btnDisabled]}
                onPress={handleMerge}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="git-merge-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Merge Selected Categories</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* 2. MOVE EXPENSES */}
          {activeTab === 'move' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Move Expenses Between Categories</Text>
              <Text style={styles.cardDesc}>
                Transfer every expense from one category to another, optionally keeping or removing the source category.
              </Text>

              <Text style={styles.sectionLabel}>From Category</Text>
              <View style={styles.targetChipsWrap}>
                {categoryStats.map((cat) => {
                  const idStr = String(cat.id);
                  const active = moveFromId === idStr;
                  return (
                    <TouchableOpacity
                      key={idStr}
                      style={[styles.pillChip, active && styles.pillChipActive]}
                      onPress={() => {
                        setMoveFromId(idStr);
                        if (moveToId === idStr) setMoveToId('');
                      }}
                    >
                      <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
                        {cat.name} ({cat.expenseCount})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.sectionLabel}>To Category</Text>
              <View style={styles.targetChipsWrap}>
                {categoryStats
                  .filter((c) => String(c.id) !== moveFromId)
                  .map((cat) => {
                    const idStr = String(cat.id);
                    const active = moveToId === idStr;
                    return (
                      <TouchableOpacity
                        key={idStr}
                        style={[styles.pillChip, active && styles.pillChipActive]}
                        onPress={() => setMoveToId(idStr)}
                      >
                        <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Update matching recurring expenses</Text>
                <Switch
                  value={moveUpdateRecurring}
                  onValueChange={setMoveUpdateRecurring}
                  trackColor={{ false: '#3A3256', true: '#0ac7b8' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Delete source category after moving</Text>
                <Switch
                  value={moveDeleteSource}
                  onValueChange={setMoveDeleteSource}
                  trackColor={{ false: '#3A3256', true: '#ff6b6b' }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.btnDisabled]}
                onPress={handleMove}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="swap-horizontal" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Move Expenses</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* 3. CLEANUP UNUSED CATEGORIES */}
          {activeTab === 'cleanup' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Clean Up Unused Categories</Text>
              <Text style={styles.cardDesc}>
                Safely remove categories that have 0 expenses, 0 recurring rules, and no pending offline entries.
              </Text>

              {unusedCategories.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="checkmark-circle-outline" size={40} color="#64C2A6" />
                  <Text style={styles.emptyTitle}>No unused categories found</Text>
                  <Text style={styles.emptySub}>All {categoryStats.length} categories are in use.</Text>
                </View>
              ) : (
                <>
                  <View style={styles.chipList}>
                    {unusedCategories.map((cat) => (
                      <View key={String(cat.id)} style={styles.selectRow}>
                        <Text style={styles.rowName}>{cat.name}</Text>
                        <Text style={styles.rowMeta}>0 expenses</Text>
                      </View>
                    ))}
                  </View>
                  <TouchableOpacity
                    style={[styles.dangerBtn, busy && styles.btnDisabled]}
                    onPress={handleCleanupUnused}
                    disabled={busy}
                  >
                    {busy ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <MaterialIcons name="delete-sweep" size={20} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>
                          Delete {unusedCategories.length} Unused
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}

          {/* 4. NORMALIZE PAYMENT METHODS */}
          {activeTab === 'payment' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Bulk Change Payment Method</Text>
              <Text style={styles.cardDesc}>
                Standardize payment methods across all past expenses (e.g., rename "UPI" to "GPay").
              </Text>

              <Text style={styles.sectionLabel}>From Payment Method</Text>
              <View style={styles.targetChipsWrap}>
                {paymentStats.map((stat) => {
                  const active = payFrom === stat.method;
                  return (
                    <TouchableOpacity
                      key={stat.method}
                      style={[styles.pillChip, active && styles.pillChipActive]}
                      onPress={() => setPayFrom(stat.method)}
                    >
                      <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
                        {stat.method} ({stat.count})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.sectionLabel}>To Payment Method</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. GPay, Cash, Credit Card"
                placeholderTextColor="#7E7899"
                value={payTo}
                onChangeText={setPayTo}
              />

              <View style={styles.targetChipsWrap}>
                {paymentStats
                  .filter((p) => p.method !== payFrom && p.method !== 'Unspecified')
                  .map((stat) => (
                    <TouchableOpacity
                      key={`suggest-${stat.method}`}
                      style={[styles.pillChip, payTo === stat.method && styles.pillChipActive]}
                      onPress={() => setPayTo(stat.method)}
                    >
                      <Text
                        style={[
                          styles.pillChipText,
                          payTo === stat.method && styles.pillChipTextActive,
                        ]}
                      >
                        {stat.method}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.btnDisabled]}
                onPress={handlePaymentNormalize}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="card-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Update Payment Method</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* 5. DUPLICATE EXPENSE FINDER */}
          {activeTab === 'duplicates' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Duplicate Expense Finder</Text>
              <Text style={styles.cardDesc}>
                Scan for expenses with the same date, category, and amount so you can review and remove accidental double entries.
              </Text>

              <TouchableOpacity
                style={[styles.primaryBtn, scanningDups && styles.btnDisabled]}
                onPress={handleScanDuplicates}
                disabled={scanningDups}
              >
                {scanningDups ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="search" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>
                      {duplicates === null ? 'Scan for Duplicates' : 'Re-scan Expenses'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {duplicates !== null && duplicates.length === 0 && (
                <View style={styles.emptyBox}>
                  <Ionicons name="checkmark-circle-outline" size={40} color="#64C2A6" />
                  <Text style={styles.emptyTitle}>No duplicates detected</Text>
                  <Text style={styles.emptySub}>Your expense history looks clean.</Text>
                </View>
              )}

              {duplicates && duplicates.length > 0 && (
                <View style={styles.dupList}>
                  {duplicates.map((group) => (
                    <View key={group.key} style={styles.dupGroup}>
                      <View style={styles.dupHeader}>
                        <Text style={styles.dupTitle}>
                          {group.categoryName} · {formatCurrency(group.amount)}
                        </Text>
                        <Text style={styles.dupDate}>{group.date}</Text>
                      </View>
                      {group.items.map((item, idx) => (
                        <View key={String(item.id)} style={styles.dupItem}>
                          <View style={styles.dupItemInfo}>
                            <Text style={styles.dupItemLabel}>
                              #{idx + 1} · {item.expense_method || 'No method'}
                            </Text>
                            {item.description ? (
                              <Text style={styles.dupItemDesc} numberOfLines={1}>
                                {item.description}
                              </Text>
                            ) : null}
                          </View>
                          <TouchableOpacity
                            style={styles.dupDeleteBtn}
                            onPress={() => handleDeleteDuplicateItem(group, item.id)}
                            disabled={busy}
                          >
                            <Ionicons name="trash-outline" size={16} color="#ff6b6b" />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#171223',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#26203A',
  },
  backButton: {
    padding: 6,
    marginRight: 10,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontFamily: 'InterBold',
  },
  headerSubtitle: {
    color: '#9E99B8',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
    marginTop: 2,
  },
  tabsWrapper: {
    borderBottomWidth: 1,
    borderBottomColor: '#26203A',
  },
  tabsRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#211B33',
  },
  tabPillActive: {
    backgroundColor: '#5A4E8E',
  },
  tabText: {
    color: '#A7A2C2',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#A7A2C2',
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#211B33',
    borderRadius: 16,
    padding: 16,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: 'InterBold',
  },
  cardDesc: {
    color: '#A7A2C2',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    marginTop: 6,
    lineHeight: 19,
  },
  sectionLabel: {
    color: '#C8BFFF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    marginTop: 18,
    marginBottom: 8,
  },
  chipList: {
    gap: 8,
  },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#28213D',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selectRowActive: {
    borderColor: '#0ac7b8',
    backgroundColor: '#1E2C36',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  rowName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  rowMeta: {
    color: '#9E99B8',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  modeToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#28213D',
    borderRadius: 10,
    padding: 4,
    marginBottom: 12,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: '#5A4E8E',
  },
  modeBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  targetChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  pillChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#28213D',
    borderWidth: 1,
    borderColor: '#372E54',
  },
  pillChipActive: {
    backgroundColor: '#5A4E8E',
    borderColor: '#C8BFFF',
  },
  pillChipText: {
    color: '#C2BDD9',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  pillChipTextActive: {
    color: '#FFFFFF',
  },
  input: {
    backgroundColor: '#28213D',
    color: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
    borderWidth: 1,
    borderColor: '#372E54',
    marginBottom: 10,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingVertical: 4,
  },
  switchLabel: {
    color: '#E2DFF2',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    flex: 1,
    marginRight: 10,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0ac7b8',
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 18,
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#e05353',
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 18,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: 'InterBold',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 6,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: 'InterBold',
    marginTop: 6,
  },
  emptySub: {
    color: '#9E99B8',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  dupList: {
    marginTop: 16,
    gap: 12,
  },
  dupGroup: {
    backgroundColor: '#28213D',
    borderRadius: 12,
    padding: 12,
  },
  dupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dupTitle: {
    color: '#FEAE65',
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  dupDate: {
    color: '#A7A2C2',
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  dupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#372E54',
  },
  dupItemInfo: {
    flex: 1,
    marginRight: 10,
  },
  dupItemLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  dupItemDesc: {
    color: '#9E99B8',
    fontSize: 12,
    marginTop: 2,
  },
  dupDeleteBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#3B2332',
  },
});
