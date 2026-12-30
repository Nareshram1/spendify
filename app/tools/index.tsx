import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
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

type ToolTab = 'organize' | 'cleanup' | 'payment' | 'duplicates';
type OrganizeMode = 'merge' | 'move';

const formatCurrency = (val: number) =>
  `₹${val.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function AdvancedToolsScreen() {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [userID, setUserID] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ToolTab>('organize');

  const [categoryStats, setCategoryStats] = useState<CategoryStat[]>([]);
  const [paymentStats, setPaymentStats] = useState<PaymentMethodStat[]>([]);

  // Organize (Merge / Move) state
  const [organizeMode, setOrganizeMode] = useState<OrganizeMode>('merge');
  const [catSearch, setCatSearch] = useState<string>('');
  const [selectedMergeIds, setSelectedMergeIds] = useState<string[]>([]);
  const [mergeTargetMode, setMergeTargetMode] = useState<'existing' | 'new'>('existing');
  const [mergeTargetId, setMergeTargetId] = useState<string>('');
  const [mergeNewName, setMergeNewName] = useState<string>('');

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

  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return categoryStats;
    return categoryStats.filter((c) => c.name.toLowerCase().includes(q));
  }, [categoryStats, catSearch]);

  // ── Merge Helpers ──────────────────────────────────────────────────────────
  const toggleMergeSource = (id: string) => {
    setSelectedMergeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    if (mergeTargetId === id) {
      setMergeTargetId('');
    }
  };

  const mergeSources = useMemo(
    () => categoryStats.filter((c) => selectedMergeIds.includes(String(c.id))),
    [categoryStats, selectedMergeIds]
  );

  const mergeTargetName = useMemo(() => {
    if (mergeTargetMode === 'existing') {
      return categoryStats.find((c) => String(c.id) === mergeTargetId)?.name || '';
    }
    return mergeNewName.trim();
  }, [mergeTargetMode, categoryStats, mergeTargetId, mergeNewName]);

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
          'Select at least 2 categories to combine into a new category.'
        );
        return;
      }
    }

    const totalExpenses = mergeSources.reduce((sum, c) => sum + c.expenseCount, 0);
    const totalAmt = mergeSources.reduce((sum, c) => sum + c.totalAmount, 0);

    Alert.alert(
      'Confirm Category Merge',
      `Combine ${mergeSources.length} ${mergeSources.length === 1 ? 'category' : 'categories'} (${totalExpenses} expenses · ${formatCurrency(totalAmt)}) into "${mergeTargetName}"?\n\nMatching recurring rules will be updated and source categories will be removed.`,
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
  const moveFromCat = categoryStats.find((c) => String(c.id) === moveFromId);
  const moveToCat = categoryStats.find((c) => String(c.id) === moveToId);

  const handleMove = () => {
    if (!moveFromId || !moveToId) {
      Alert.alert('Select Categories', 'Choose both source and target categories.');
      return;
    }
    if (moveFromId === moveToId) {
      Alert.alert('Invalid Selection', 'Source and target categories must be different.');
      return;
    }
    if (!moveFromCat || !moveToCat) return;

    if (moveFromCat.expenseCount === 0 && moveFromCat.recurringCount === 0 && !moveDeleteSource) {
      Alert.alert('Nothing to Move', `"${moveFromCat.name}" has 0 expenses and 0 recurring rules.`);
      return;
    }

    Alert.alert(
      'Confirm Move Expenses',
      `Move ${moveFromCat.expenseCount} expense(s) (${formatCurrency(moveFromCat.totalAmount)}) from "${moveFromCat.name}" to "${moveToCat.name}"?${
        moveDeleteSource ? `\n\n"${moveFromCat.name}" will be deleted afterwards.` : ''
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
                `Moved ${res.movedExpenses} expense(s) to "${moveToCat.name}".${
                  res.updatedRecurring > 0
                    ? ` Updated ${res.updatedRecurring} recurring rule(s).`
                    : ''
                }${res.deletedSource ? ` Deleted "${moveFromCat.name}".` : ''}`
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
              Alert.alert('Updated', `Updated ${res.updatedCount} expense(s) to "${target}".`);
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

  const removeDuplicateIdsLocally = (deletedIds: (string | number)[]) => {
    const idSet = new Set(deletedIds.map(String));
    setDuplicates((prev) => {
      if (!prev) return prev;
      return prev
        .map((g) => ({
          ...g,
          items: g.items.filter((item) => !idSet.has(String(item.id))),
        }))
        .filter((g) => g.items.length > 1);
    });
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
              removeDuplicateIdsLocally([expenseId]);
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

  const handleKeepFirstDuplicate = (group: DuplicateExpenseGroup) => {
    const extraIds = group.items.slice(1).map((i) => i.id);
    if (extraIds.length === 0) return;

    Alert.alert(
      'Keep 1st & Delete Rest',
      `Keep the first ₹${group.amount} "${group.categoryName}" entry on ${group.date} and delete ${extraIds.length} duplicate(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Delete ${extraIds.length}`,
          style: 'destructive',
          onPress: async () => {
            try {
              setBusy(true);
              await deleteExpensesByIds(userID, extraIds);
              removeDuplicateIdsLocally(extraIds);
              await loadAll(userID);
            } catch (err: any) {
              Alert.alert('Delete Failed', err?.message || 'Could not delete duplicates.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const tabs: { key: ToolTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'organize', label: 'Categories', icon: 'git-merge-outline' },
    { key: 'cleanup', label: 'Cleanup', icon: 'trash-outline' },
    { key: 'payment', label: 'Methods', icon: 'card-outline' },
    { key: 'duplicates', label: 'Duplicates', icon: 'copy-outline' },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right', 'bottom']}>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={stylePalette.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle}>Data & Cleanup Tools</Text>
          <Text style={styles.headerSubtitle}>Organize categories, methods & duplicates</Text>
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
                  color={active ? '#FFFFFF' : '#8E8E93'}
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
          <ActivityIndicator size="large" color={stylePalette.textPrimary} />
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
              tintColor="#FFFFFF"
              colors={['#FFFFFF']}
            />
          }
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* 1. ORGANIZE CATEGORIES (MERGE OR MOVE) */}
          {activeTab === 'organize' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Organize Categories</Text>
              <Text style={styles.cardDesc}>
                Merge multiple categories into one, or move expenses from one category to another.
              </Text>

              {/* Mode Switcher */}
              <View style={styles.modeToggleRow}>
                <TouchableOpacity
                  style={[styles.modeBtn, organizeMode === 'merge' && styles.modeBtnActive]}
                  onPress={() => setOrganizeMode('merge')}
                >
                  <Text style={styles.modeBtnText}>Merge Multiple</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeBtn, organizeMode === 'move' && styles.modeBtnActive]}
                  onPress={() => setOrganizeMode('move')}
                >
                  <Text style={styles.modeBtnText}>Move One</Text>
                </TouchableOpacity>
              </View>

              {/* Search Bar */}
              {categoryStats.length > 6 && (
                <View style={styles.searchWrap}>
                  <Ionicons name="search" size={16} color={stylePalette.textSecondary} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Filter categories..."
                    placeholderTextColor="#7E7899"
                    value={catSearch}
                    onChangeText={setCatSearch}
                  />
                  {catSearch.length > 0 && (
                    <TouchableOpacity onPress={() => setCatSearch('')}>
                      <Ionicons name="close-circle" size={16} color={stylePalette.textSecondary} />
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {organizeMode === 'merge' ? (
                <>
                  <Text style={styles.sectionLabel}>
                    1. Select categories to merge ({selectedMergeIds.length} selected)
                  </Text>
                  <View style={styles.chipList}>
                    {filteredCategories.map((cat) => {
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
                              color={selected ? '#FFFFFF' : '#636366'}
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

                  {mergeSources.length > 0 && mergeTargetName.length > 0 && (
                    <View style={styles.previewBox}>
                      <Text style={styles.previewTitle}>Preview</Text>
                      <Text style={styles.previewText}>
                        {mergeSources.map((s) => s.name).join(' + ')} → {mergeTargetName}
                      </Text>
                      <Text style={styles.previewSub}>
                        Moves {mergeSources.reduce((s, c) => s + c.expenseCount, 0)} expenses (
                        {formatCurrency(mergeSources.reduce((s, c) => s + c.totalAmount, 0))}) and removes{' '}
                        {mergeSources.length} old {mergeSources.length === 1 ? 'category' : 'categories'}.
                      </Text>
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.primaryBtn, busy && styles.btnDisabled]}
                    onPress={handleMerge}
                    disabled={busy}
                  >
                    {busy ? (
                      <ActivityIndicator color={stylePalette.textPrimary} />
                    ) : (
                      <>
                        <Ionicons name="git-merge-outline" size={18} color={stylePalette.textPrimary} />
                        <Text style={styles.primaryBtnText}>Merge Selected Categories</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.sectionLabel}>1. From Category</Text>
                  <View style={styles.targetChipsWrap}>
                    {filteredCategories.map((cat) => {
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

                  <Text style={styles.sectionLabel}>2. To Category</Text>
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
                      trackColor={{ false: '#27272A', true: '#FFFFFF' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  <View style={styles.switchRow}>
                    <Text style={styles.switchLabel}>Delete source category after moving</Text>
                    <Switch
                      value={moveDeleteSource}
                      onValueChange={setMoveDeleteSource}
                      trackColor={{ false: '#27272A', true: '#ff6b6b' }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {moveFromCat && moveToCat && (
                    <View style={styles.previewBox}>
                      <Text style={styles.previewTitle}>Preview</Text>
                      <Text style={styles.previewText}>
                        {moveFromCat.name} → {moveToCat.name}
                      </Text>
                      <Text style={styles.previewSub}>
                        Moves {moveFromCat.expenseCount} expense(s) ({formatCurrency(moveFromCat.totalAmount)}).
                        {moveDeleteSource ? ` "${moveFromCat.name}" will be deleted.` : ''}
                      </Text>
                    </View>
                  )}

                  <TouchableOpacity
                    style={[styles.primaryBtn, busy && styles.btnDisabled]}
                    onPress={handleMove}
                    disabled={busy}
                  >
                    {busy ? (
                      <ActivityIndicator color={stylePalette.textPrimary} />
                    ) : (
                      <>
                        <Ionicons name="swap-horizontal" size={18} color={stylePalette.textPrimary} />
                        <Text style={styles.primaryBtnText}>Move Expenses</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}

          {/* 2. CLEANUP UNUSED CATEGORIES */}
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
                  <View style={[styles.chipList, { marginTop: 14 }]}>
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
                      <ActivityIndicator color={stylePalette.textPrimary} />
                    ) : (
                      <>
                        <MaterialIcons name="delete-sweep" size={20} color={stylePalette.textPrimary} />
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

          {/* 3. NORMALIZE PAYMENT METHODS */}
          {activeTab === 'payment' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Bulk Change Payment Method</Text>
              <Text style={styles.cardDesc}>
                Standardize payment methods across all past expenses (e.g., rename "UPI" to "GPay").
              </Text>

              <Text style={styles.sectionLabel}>1. From Payment Method</Text>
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

              <Text style={styles.sectionLabel}>2. To Payment Method</Text>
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

              {payFrom && payTo.trim().length > 0 && payFrom !== payTo.trim() && (
                <View style={styles.previewBox}>
                  <Text style={styles.previewTitle}>Preview</Text>
                  <Text style={styles.previewText}>
                    {payFrom} → {payTo.trim()}
                  </Text>
                  <Text style={styles.previewSub}>
                    Updates {paymentStats.find((p) => p.method === payFrom)?.count || 0} expense(s).
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={[styles.primaryBtn, busy && styles.btnDisabled]}
                onPress={handlePaymentNormalize}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color={stylePalette.textPrimary} />
                ) : (
                  <>
                    <Ionicons name="card-outline" size={18} color={stylePalette.textPrimary} />
                    <Text style={styles.primaryBtnText}>Update Payment Method</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* 4. DUPLICATE EXPENSE FINDER */}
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
                  <ActivityIndicator color={stylePalette.textPrimary} />
                ) : (
                  <>
                    <Ionicons name="search" size={18} color={stylePalette.textPrimary} />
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
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dupTitle}>
                            {group.categoryName} · {formatCurrency(group.amount)}
                          </Text>
                          <Text style={styles.dupDate}>
                            {group.date} · {group.items.length} entries
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={styles.keepFirstBtn}
                          onPress={() => handleKeepFirstDuplicate(group)}
                          disabled={busy}
                        >
                          <Text style={styles.keepFirstText}>Keep 1st</Text>
                        </TouchableOpacity>
                      </View>
                      {group.items.map((item, idx) => (
                        <View key={String(item.id)} style={styles.dupItem}>
                          <View style={styles.dupItemInfo}>
                            <Text style={styles.dupItemLabel}>
                              #{idx + 1} · {item.expense_method || 'Unspecified'}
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

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: palette.separator,
  },
  backButton: {
    padding: 6,
    marginRight: 10,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    color: palette.textPrimary,
    fontSize: 20,
    fontFamily: 'InterBold',
  },
  headerSubtitle: {
    color: palette.textSecondary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
    marginTop: 2,
  },
  tabsWrapper: {
    borderBottomWidth: 1,
    borderBottomColor: palette.separator,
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
    backgroundColor: palette.surface,
  },
  tabPillActive: {
    backgroundColor: palette.surfaceElevated,
  },
  tabText: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  tabTextActive: {
    color: palette.textPrimary,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: palette.textSecondary,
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
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 16,
  },
  cardTitle: {
    color: palette.textPrimary,
    fontSize: 18,
    fontFamily: 'InterBold',
  },
  cardDesc: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    marginTop: 6,
    lineHeight: 19,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    marginTop: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  searchInput: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 13,
  },
  sectionLabel: {
    color: palette.textPrimary,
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
    backgroundColor: palette.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  selectRowActive: {
    borderColor: '#FFFFFF',
    backgroundColor: palette.surfaceElevated,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  rowName: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  rowMeta: {
    color: palette.textSecondary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  modeToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    marginBottom: 8,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: palette.surfaceElevated,
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: palette.surfaceElevated,
  },
  modeBtnText: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  targetChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  pillChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  pillChipActive: {
    backgroundColor: palette.primary,
    borderColor: '#FFFFFF',
  },
  pillChipText: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  pillChipTextActive: {
    color: palette.onPrimary,
  },
  input: {
    backgroundColor: palette.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.separator,
    paddingHorizontal: 14,
    paddingVertical: 11,
    color: palette.textPrimary,
    fontSize: 14,
    marginBottom: 10,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  switchLabel: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
    flex: 1,
    marginRight: 12,
  },
  previewBox: {
    marginTop: 16,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    gap: 4,
  },
  previewTitle: {
    color: palette.textPrimary,
    fontSize: 11,
    fontFamily: 'InterBold',
    letterSpacing: 0.6,
  },
  previewText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  previewSub: {
    color: palette.textSecondary,
    fontSize: 12,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 18,
  },
  dangerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#D9434E',
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 18,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 6,
  },
  emptyTitle: {
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: 'InterBold',
    marginTop: 6,
  },
  emptySub: {
    color: palette.textSecondary,
    fontSize: 12,
  },
  dupList: {
    marginTop: 16,
    gap: 12,
  },
  dupGroup: {
    backgroundColor: palette.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  dupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  dupTitle: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  dupDate: {
    color: palette.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  keepFirstBtn: {
    backgroundColor: palette.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  keepFirstText: {
    color: palette.textPrimary,
    fontSize: 12,
    fontFamily: 'InterBold',
  },
  dupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.surface,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dupItemInfo: {
    flex: 1,
    marginRight: 10,
  },
  dupItemLabel: {
    color: palette.textSecondary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  dupItemDesc: {
    color: palette.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  dupDeleteBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: palette.surfaceElevated,
  },
}));
