import React, { useState, useEffect, useCallback } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  FlatList, 
  Modal, 
  Alert, 
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
  Keyboard
} from 'react-native';
import {
  fetchTransactions as fetchTransactionsFromDB,
  addTransaction as addTransactionToDB,
  deleteTransaction as deleteTransactionFromDB,
  updateTransactionAmount as updateTransactionAmountDB,
} from '../../utils/database';
import { Ionicons } from '@expo/vector-icons';

interface Transaction {
  id: number;
  amount: number;
  person_name: string;
  date: string;
  user_id?: string;
  description?: string;
}

interface LendingsAndBorrowingsPageProp {
  userID: string;
}

const LendingsAndBorrowingsPage: React.FC<LendingsAndBorrowingsPageProp> = ({ userID }) => {
  const [amount, setAmount] = useState<string>('');
  const [personName, setPersonName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [type, setType] = useState<'lending' | 'borrowing'>('lending');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isModalVisible, setIsModalVisible] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isAddingTransaction, setIsAddingTransaction] = useState<boolean>(false);
  // Adjust balance modal state (Add and Minus)
  const [adjustTarget, setAdjustTarget] = useState<Transaction | null>(null);
  const [adjustMode, setAdjustMode] = useState<'add' | 'subtract'>('add');
  const [adjustAmount, setAdjustAmount] = useState<string>('');
  const [isAdjusting, setIsAdjusting] = useState<boolean>(false);

  useEffect(() => {
    fetchTransactions();
  }, [type, userID]);

  const fetchTransactions = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setIsLoading(true);
      const data = await fetchTransactionsFromDB(userID, type);
      setTransactions(data);
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [type, userID]);

  const onRefresh = useCallback(() => {
    setIsRefreshing(true);
    fetchTransactions(false);
  }, [fetchTransactions]);

  const handleTypeChange = (newType: 'lending' | 'borrowing') => {
    if (newType !== type) {
      setType(newType);
      setIsLoading(true);
    }
  };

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
      Alert.alert('Validation Error', 'Please enter person\'s name');
      return false;
    }
    
    return true;
  };

const addTransaction = async () => {
  if (!validateInput()) return;

  try {
    setIsAddingTransaction(true);
    Keyboard.dismiss();

    const transactionData = {
      amount: parseFloat(amount),
      person_name: personName.trim(),
      description: description.trim() ? description.trim() : undefined,
    };

    await addTransactionToDB(userID, type, transactionData);
    setAmount('');
    setPersonName('');
    setDescription('');
    setIsModalVisible(false);
    await fetchTransactions(false);
  } catch (error) {
    console.error('Error adding transaction:', error);
  } finally {
    setIsAddingTransaction(false);
  }
};


const deleteTransaction = async (transactionId: number, personName: string) => {
  Alert.alert(
    'Confirm Delete',
    `Are you sure you want to delete the transaction with ${personName}?`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTransactionFromDB(type, transactionId);
            setTransactions(prev =>
              prev.filter(transaction => transaction.id !== transactionId)
            );
            Alert.alert('Success', 'Transaction deleted successfully');
          } catch (error) {
            console.error('Error deleting transaction:', error);
            Alert.alert('Error', 'Failed to delete transaction');
          }
        },
      },
    ]
  );
};

const settleTransaction = async (transactionId: number, personName: string) => {
  Alert.alert(
    'Mark as Settled',
    `Mark the transaction with ${personName} as settled? This will remove it from your records.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Settled ✓',
        onPress: async () => {
          try {
            await deleteTransactionFromDB(type, transactionId);
            setTransactions(prev =>
              prev.filter(transaction => transaction.id !== transactionId)
            );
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
          `Deducting ₹${val.toFixed(2)} will bring the balance to ₹0. Mark this transaction as settled?`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Settle ✓',
              onPress: async () => {
                try {
                  setIsAdjusting(true);
                  await deleteTransactionFromDB(type, adjustTarget.id);
                  setTransactions(prev => prev.filter(t => t.id !== adjustTarget.id));
                  setAdjustTarget(null);
                  setAdjustAmount('');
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

    const newAmount = adjustMode === 'add'
      ? adjustTarget.amount + val
      : adjustTarget.amount - val;

    const now = new Date().toISOString();

    try {
      setIsAdjusting(true);
      await updateTransactionAmountDB(type, adjustTarget.id, newAmount);
      setTransactions(prev =>
        prev.map(t =>
          t.id === adjustTarget.id ? { ...t, amount: newAmount, date: now } : t
        )
      );
      setAdjustTarget(null);
      setAdjustAmount('');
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
      return `${datePart} • ${timePart}`;
    } catch {
      return dateString;
    }
  };

  const getTotalAmount = (): number => {
    return transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  };

  const renderTransactionItem = ({ item }: { item: Transaction }) => (
    <View style={styles.transactionCard}>
      <View style={styles.transactionContent}>
        <View style={styles.transactionInfo}>
          <Text style={styles.personName}>{item.person_name}</Text>
          {item.description && (
            <Text style={styles.descriptionText}>{item.description}</Text>
          )}
          <View style={styles.dateRow}>
            <Ionicons name="time-outline" size={12} color="rgba(255,255,255,0.4)" />
            <Text style={styles.dateText}>{formatDateTime(item.date)}</Text>
          </View>
        </View>
        <View style={styles.amountContainer}>
          <Text style={[
            styles.amountText,
            { color: type === 'lending' ? '#4CAF50' : '#FF6B6B' }
          ]}>
            {type === 'lending' ? '+' : '-'}₹{item.amount.toFixed(2)}
          </Text>
        </View>
      </View>
      <View style={styles.actionButtonsContainer}>
        <TouchableOpacity
          style={styles.actionIconBtn}
          onPress={() => {
            setAdjustTarget(item);
            setAdjustMode('add');
            setAdjustAmount('');
          }}
          hitSlop={6}
        >
          <Ionicons name="create-outline" size={20} color="#FEAE65" />
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.actionIconBtn} 
          onPress={() => settleTransaction(item.id, item.person_name)}
          hitSlop={6}
        >
          <Ionicons name="checkmark-circle-outline" size={20} color="#4CAF50" />
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.actionIconBtn} 
          onPress={() => deleteTransaction(item.id, item.person_name)}
          hitSlop={6}
        >
          <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderLoadingState = () => (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#0ac7b8" />
      <Text style={styles.loadingText}>Loading transactions...</Text>
    </View>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyListContainer}>
      <Ionicons 
        name={type === 'lending' ? 'cash-outline' : 'card-outline'} 
        size={64} 
        color="rgba(255,255,255,0.3)" 
      />
      <Text style={styles.emptyListText}>
        No {type === 'lending' ? 'lending' : 'borrowing'} transactions yet
      </Text>
      <Text style={styles.emptyListSubtext}>
        Tap the button below to add your first transaction
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.headerTitle}>
        {type === 'lending' ? 'Money You Lent' : 'Money You Borrowed'}
      </Text>

      <View style={styles.toggleContainer}>
        <TouchableOpacity 
          style={[
            styles.toggleButton, 
            type === 'lending' && styles.activeToggleButton
          ]} 
          onPress={() => handleTypeChange('lending')}
        >
          <Text style={[
            styles.toggleButtonText,
            type === 'lending' && styles.activeToggleButtonText
          ]}>Lend</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[
            styles.toggleButton, 
            type === 'borrowing' && styles.activeToggleButton
          ]} 
          onPress={() => handleTypeChange('borrowing')}
        >
          <Text style={[
            styles.toggleButtonText,
            type === 'borrowing' && styles.activeToggleButtonText
          ]}>Borrow</Text>
        </TouchableOpacity>
      </View>

      {/* Total Amount Summary */}
      {transactions.length > 0 && (
        <View style={styles.summaryContainer}>
          <Text style={styles.summaryLabel}>
            Total {type === 'lending' ? 'Lent' : 'Borrowed'}:
          </Text>
          <Text style={[
            styles.summaryAmount,
            { color: type === 'lending' ? '#4CAF50' : '#FF6B6B' }
          ]}>
            ₹{getTotalAmount().toFixed(2)}
          </Text>
        </View>
      )}

      {isLoading ? (
        renderLoadingState()
      ) : (
        <FlatList
          data={transactions}
          renderItem={renderTransactionItem}
          keyExtractor={(item) => item.id.toString()}
          ListEmptyComponent={renderEmptyState}
          contentContainerStyle={styles.flatListContainer}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              colors={['#0ac7b8']}
              tintColor="#0ac7b8"
            />
          }
        />
      )}

      <TouchableOpacity 
        style={styles.addTransactionButton} 
        onPress={() => setIsModalVisible(true)}
      >
        <Ionicons name="add-circle" size={24} color="white" />
        <Text style={styles.addTransactionButtonText}>
          Add {type === 'lending' ? 'Lending' : 'Borrowing'}
        </Text>
      </TouchableOpacity>

      {/* Adjust Balance Modal (Add & Minus) */}
      <Modal
        visible={adjustTarget !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setAdjustTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.addMoreModalContent}>
            <Text style={styles.addMoreTitle}>
              {adjustMode === 'add' ? 'Add to' : 'Deduct from'} {adjustTarget?.person_name}
            </Text>
            <Text style={styles.addMoreCurrent}>
              Current Balance: ₹{adjustTarget?.amount.toFixed(2)}
            </Text>

            {/* Segmented Switcher for Add / Deduct */}
            <View style={styles.adjustModeSwitcher}>
              <TouchableOpacity
                style={[
                  styles.adjustModeBtn,
                  adjustMode === 'add' && styles.adjustModeBtnActiveAdd,
                ]}
                onPress={() => setAdjustMode('add')}
              >
                <Ionicons
                  name="add"
                  size={16}
                  color={adjustMode === 'add' ? 'white' : '#888'}
                />
                <Text
                  style={[
                    styles.adjustModeBtnText,
                    adjustMode === 'add' && styles.adjustModeBtnTextActive,
                  ]}
                >
                  Add More
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.adjustModeBtn,
                  adjustMode === 'subtract' && styles.adjustModeBtnActiveSub,
                ]}
                onPress={() => setAdjustMode('subtract')}
              >
                <Ionicons
                  name="remove"
                  size={16}
                  color={adjustMode === 'subtract' ? 'white' : '#888'}
                />
                <Text
                  style={[
                    styles.adjustModeBtnText,
                    adjustMode === 'subtract' && styles.adjustModeBtnTextActive,
                  ]}
                >
                  Deduct
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.addMoreInput}
              placeholder={adjustMode === 'add' ? 'Amount to add (₹)' : 'Amount to deduct (₹)'}
              placeholderTextColor="#888"
              keyboardType="numeric"
              value={adjustAmount}
              onChangeText={setAdjustAmount}
              autoFocus
            />

            {/* Live New Balance Preview */}
            {parseFloat(adjustAmount) > 0 && adjustTarget && (
              <Text style={styles.newBalancePreview}>
                New Balance: ₹
                {(
                  adjustMode === 'add'
                    ? adjustTarget.amount + parseFloat(adjustAmount)
                    : Math.max(0, adjustTarget.amount - parseFloat(adjustAmount))
                ).toFixed(2)}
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
                  adjustMode === 'add' ? styles.addButton : styles.subButton,
                ]}
                onPress={handleAdjustBalance}
                disabled={isAdjusting}
              >
                {isAdjusting ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text style={styles.modalButtonText}>
                    {adjustMode === 'add' ? 'Add' : 'Deduct'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal 
        visible={isModalVisible} 
        transparent={true} 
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
              placeholderTextColor="#888"
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
              editable={!isAddingTransaction}
            />
            
            <TextInput
              style={styles.inputField}
              placeholder="Person's Name"
              placeholderTextColor="#888"
              value={personName}
              onChangeText={setPersonName}
              editable={!isAddingTransaction}
            />
            
            <TextInput
              style={[styles.inputField, styles.descriptionInput]}
              placeholder="Description (optional)"
              placeholderTextColor="#888"
              value={description}
              onChangeText={setDescription}
              multiline={true}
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
                style={[styles.modalButton, styles.addButton]} 
                onPress={addTransaction}
                disabled={isAddingTransaction}
              >
                {isAddingTransaction ? (
                  <ActivityIndicator size="small" color="white" />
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#171223',
    padding: 10,
  },
  headerTitle: {
    fontSize: 24,
    color: 'white',
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  toggleContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 10,
    padding: 5,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  activeToggleButton: {
    backgroundColor: 'white',
  },
  toggleButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  activeToggleButtonText: {
    color: 'black',
  },
  summaryContainer: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    padding: 15,
    marginBottom: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  summaryAmount: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: 'white',
    marginTop: 10,
    fontSize: 16,
  },
  flatListContainer: {
    paddingBottom: 20,
    flexGrow: 1,
  },
  transactionCard: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    marginBottom: 10,
  },
  transactionContent: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  transactionInfo: {
    flex: 1,
  },
  personName: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  descriptionText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    marginTop: 2,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  dateText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 11,
    marginLeft: 3,
  },
  amountContainer: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 4,
  },
  actionIconBtn: {
    padding: 3,
  },
  addMoreModalContent: {
    width: '85%',
    backgroundColor: '#1E1B2E',
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(254,174,101,0.3)',
  },
  addMoreTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
    textAlign: 'center',
  },
  addMoreCurrent: {
    fontSize: 14,
    color: '#B0B0B0',
    marginBottom: 14,
  },
  adjustModeSwitcher: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    padding: 3,
    marginBottom: 16,
    width: '100%',
  },
  adjustModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 9,
    gap: 4,
  },
  adjustModeBtnActiveAdd: {
    backgroundColor: '#FEAE65',
  },
  adjustModeBtnActiveSub: {
    backgroundColor: '#0ac7b8',
  },
  adjustModeBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#888',
  },
  adjustModeBtnTextActive: {
    color: '#1E1B2E',
  },
  newBalancePreview: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 14,
    fontWeight: '500',
  },
  subButton: {
    backgroundColor: '#0ac7b8',
  },
  addMoreInput: {
    width: '100%',
    backgroundColor: '#2a2438',
    borderRadius: 12,
    padding: 15,
    marginBottom: 14,
    fontSize: 18,
    color: 'white',
    textAlign: 'center',
    borderWidth: 1,
    borderColor: 'rgba(254,174,101,0.4)',
  },
  emptyListContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },
  emptyListText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 15,
    textAlign: 'center',
  },
  emptyListSubtext: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 14,
    marginTop: 5,
    textAlign: 'center',
  },
  addTransactionButton: {
    backgroundColor: '#0ac7b8',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 15,
    borderRadius: 20,
    marginBottom: 20,
    width: "70%",
    marginHorizontal: "15%",
  },
  addTransactionButtonText: {
    color: 'white',
    marginLeft: 10,
    fontWeight: 'bold',
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '90%',
    backgroundColor: 'white',
    borderRadius: 15,
    padding: 20,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
    color: '#333',
  },
  inputField: {
    width: '100%',
    backgroundColor: '#f0f0f0',
    borderRadius: 10,
    padding: 15,
    marginBottom: 15,
    fontSize: 16,
  },
  descriptionInput: {
    height: 80,
  },
  modalButtonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 10,
  },
  modalButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  cancelButton: {
    backgroundColor: '#E0E0E0',
  },
  cancelButtonText: {
    fontWeight: 'bold',
    color: '#666',
  },
  addButton: {
    backgroundColor: '#0ac7b8',
  },
  modalButtonText: {
    fontWeight: 'bold',
    color: 'white',
  },
});

export default LendingsAndBorrowingsPage;