import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Alert,
  ScrollView,
  Modal,
  Animated,
  ActivityIndicator,
  Platform,
  TextInput,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { deleteValueFor, getValueFor } from '../../utils/secureStore';
import { router } from 'expo-router';
import { clearExpenseWidgets } from '@/utils/expenseWidgets';
import {
  fetchUserInfoById,
  logoutUser,
  deleteUserExpenses,
  deleteUserAccount,
} from '@/utils/database';
import { supabase } from '@/utils/supabaseClient';
import {
  AppAnnouncement,
  MASTER_USER_ID,
  createAnnouncement,
  fetchAllAnnouncementsAdmin,
  fetchRemoteUpdateConfig,
  toggleAnnouncementActive,
  upsertRemoteUpdateConfig,
} from '@/utils/appConfigRemote';
import * as FileSystem from 'expo-file-system';
import appConfig from '../../app.json';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface UserInfo {
  name: string;
  email: string;
  memberSince: string;
}

function Account(): JSX.Element {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [userInfo, setUserInfo] = useState<UserInfo>({
    name: 'Loading...',
    email: 'Loading...',
    memberSince: 'Loading...',
  });
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [isDeleteModalVisible, setDeleteModalVisible] = useState(false);
  const [isExportModalVisible, setExportModalVisible] = useState(false);
  const [isPasswordModalVisible, setPasswordModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // Master Admin state
  const [isAdminModalVisible, setAdminModalVisible] = useState(false);
  const [adminTab, setAdminTab] = useState<'update' | 'news'>('update');
  const [adminBusy, setAdminBusy] = useState(false);
  const [minVersion, setMinVersion] = useState(appConfig.expo.version);
  const [latestVersion, setLatestVersion] = useState(appConfig.expo.version);
  const [forceUpdate, setForceUpdate] = useState(false);
  const [updateUrl, setUpdateUrl] = useState('');
  const [updateTitle, setUpdateTitle] = useState('Update Available');
  const [updateMessage, setUpdateMessage] = useState('Please update Spendify to the latest version.');
  const [newsTitle, setNewsTitle] = useState('');
  const [newsMessage, setNewsMessage] = useState('');
  const [newsBadge, setNewsBadge] = useState('News');
  const [newsDays, setNewsDays] = useState('7');
  const [newsCtaLabel, setNewsCtaLabel] = useState('');
  const [newsCtaUrl, setNewsCtaUrl] = useState('');
  const [announcements, setAnnouncements] = useState<AppAnnouncement[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  useEffect(() => {
    const fetchUserData = async () => {
      const storedUserId = await getValueFor('user_id');
      if (storedUserId) {
        setCurrentUserId(storedUserId);
        const { data, error } = await fetchUserInfoById(storedUserId);

        if (error) {
          console.error('Error fetching user data:', error);
          Alert.alert('Error', 'Failed to fetch user information.');
        } else if (data) {
          let formattedMemberSince = 'N/A';
          if (data.created_at) {
            const dateObj = new Date(data.created_at);
            const year = dateObj.getFullYear();
            const month = monthNames[dateObj.getMonth()];
            const day = dateObj.getDate();
            formattedMemberSince = `${month} ${day}, ${year}`;
          }

          setUserInfo({
            name: data.name || 'N/A',
            email: data.email || 'N/A',
            memberSince: formattedMemberSince,
          });
        }
      } else {
        router.replace('/');
      }
    };

    fetchUserData();

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const handleChangePassword = (): void => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setPasswordModalVisible(true);
  };

  const submitChangePassword = async (): Promise<void> => {
    if (!currentPassword) {
      Alert.alert('Missing Field', 'Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert('Weak Password', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      Alert.alert('Mismatch', 'New passwords do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      Alert.alert('Same Password', 'New password must be different from your current password.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const emailToVerify = userInfo.email && userInfo.email !== 'N/A'
        ? userInfo.email
        : (await getValueFor('user_email')) || '';

      if (!emailToVerify) {
        Alert.alert('Error', 'Account email not found. Please log out and sign in again.');
        return;
      }

      // Verify current password & ensure a fresh active Supabase session
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: emailToVerify,
        password: currentPassword,
      });
      if (signInErr) {
        Alert.alert('Incorrect Password', 'Your current password is incorrect.');
        return;
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setPasswordModalVisible(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      Alert.alert('Success', 'Your password has been updated.');
    } catch (error: any) {
      Alert.alert('Update Failed', error?.message || 'Could not update password.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const openAdminPanel = async () => {
    setAdminModalVisible(true);
    setAdminBusy(true);
    try {
      const [cfg, list] = await Promise.all([
        fetchRemoteUpdateConfig(),
        fetchAllAnnouncementsAdmin().catch(() => []),
      ]);
      if (cfg) {
        setMinVersion(cfg.min_version || appConfig.expo.version);
        setLatestVersion(cfg.latest_version || appConfig.expo.version);
        setForceUpdate(Boolean(cfg.force_update));
        setUpdateUrl(cfg.update_url || '');
        setUpdateTitle(cfg.update_title || 'Update Available');
        setUpdateMessage(cfg.update_message || '');
      }
      setAnnouncements(list);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleSaveUpdateConfig = async () => {
    if (!minVersion.trim() || !latestVersion.trim()) {
      Alert.alert('Missing Version', 'Enter both minimum and latest versions (e.g. 2.9.2).');
      return;
    }
    setAdminBusy(true);
    try {
      await upsertRemoteUpdateConfig({
        min_version: minVersion,
        latest_version: latestVersion,
        force_update: forceUpdate,
        update_url: updateUrl,
        update_title: updateTitle,
        update_message: updateMessage,
      });
      Alert.alert('Saved', 'Remote app update settings updated.');
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save config.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handlePublishAnnouncement = async () => {
    if (!newsTitle.trim() || !newsMessage.trim()) {
      Alert.alert('Missing Fields', 'Enter a title and message for the announcement.');
      return;
    }
    const days = Math.max(1, parseInt(newsDays, 10) || 7);
    const startsAt = new Date().toISOString();
    const endsAt = new Date(Date.now() + days * 86400000).toISOString();

    setAdminBusy(true);
    try {
      const created = await createAnnouncement({
        title: newsTitle,
        message: newsMessage,
        badge: newsBadge,
        starts_at: startsAt,
        ends_at: endsAt,
        cta_label: newsCtaLabel,
        cta_url: newsCtaUrl,
      });
      setAnnouncements((prev) => [created, ...prev]);
      setNewsTitle('');
      setNewsMessage('');
      setNewsCtaLabel('');
      setNewsCtaUrl('');
      Alert.alert('Published', `Announcement active for ${days} day(s).`);
    } catch (err: any) {
      Alert.alert('Publish Failed', err?.message || 'Could not publish announcement.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleToggleAnnouncement = async (item: AppAnnouncement) => {
    try {
      await toggleAnnouncementActive(item.id, !item.is_active);
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, is_active: !a.is_active } : a))
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update announcement.');
    }
  };

  const sanitizeCsvCell = (value: unknown): string => {
    const raw = value === null || value === undefined ? '' : String(value);
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const buildLocalExportContent = async (
    userId: string,
    format: 'csv' | 'json'
  ): Promise<string> => {
    const { data: rows, error } = await supabase
      .from('expenses')
      .select('id, amount, description, expense_date, expense_method, category:categories(name)')
      .eq('user_id', userId)
      .order('expense_date', { ascending: false });

    if (error) throw new Error(error.message);
    const normalized = (rows || []).map((r: any) => ({
      date: r.expense_date,
      category: r.category?.name || 'Uncategorized',
      amount: r.amount,
      payment_method: r.expense_method || '',
      description: r.description || '',
    }));

    if (format === 'json') {
      return JSON.stringify(normalized, null, 2);
    }

    const header = ['Date', 'Category', 'Amount', 'Payment Method', 'Description'].join(',');
    const lines = normalized.map((row) =>
      [
        sanitizeCsvCell(row.date),
        sanitizeCsvCell(row.category),
        sanitizeCsvCell(row.amount),
        sanitizeCsvCell(row.payment_method),
        sanitizeCsvCell(row.description),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  };

  const handleExportData = (format: 'csv' | 'json') => {
    exportData(format);
  };

  const exportData = async (format: 'csv' | 'json') => {
    setIsLoading(true);
    try {
      const userId = await getValueFor('user_id');
      if (!userId) {
        Alert.alert('Error', 'User not found.');
        return;
      }

      let fileContent = '';
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }

        const response = await fetch('https://spendify-hub.vercel.app/api/exportData', {
          method: 'POST',
          headers,
          body: JSON.stringify({ userId, format }),
        });

        if (!response.ok) {
          throw new Error(`Server returned ${response.status}`);
        }
        const raw = await (format === 'json' ? response.json() : response.text());
        fileContent = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
      } catch {
        fileContent = await buildLocalExportContent(userId, format);
      }

      const safeName = (userInfo.name || 'spendify')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 24);
      const dateStamp = new Date().toISOString().split('T')[0];
      const fileName = `spendify_${safeName}_${dateStamp}.${format}`;
      const mimeType = format === 'csv' ? 'text/csv' : 'application/json';

      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework) {
        const permissions =
          await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!permissions.granted) {
          Alert.alert('Export Cancelled', 'Storage permission is required to save the file.');
          return;
        }
        const safUri = await FileSystem.StorageAccessFramework.createFileAsync(
          permissions.directoryUri,
          fileName,
          mimeType
        );
        await FileSystem.writeAsStringAsync(safUri, fileContent, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        setExportModalVisible(false);
        Alert.alert('Saved to Device', `"${fileName}" has been downloaded to your selected folder.`);
      } else {
        const baseDir = FileSystem.documentDirectory || FileSystem.cacheDirectory;
        if (!baseDir) {
          throw new Error('Local storage directory is unavailable.');
        }
        const fileUri = `${baseDir}${fileName}`;
        await FileSystem.writeAsStringAsync(fileUri, fileContent, {
          encoding: FileSystem.EncodingType.UTF8,
        });
        setExportModalVisible(false);
        Alert.alert('Saved Locally', `"${fileName}" has been saved to app storage.`);
      }
    } catch (error) {
      console.error('Export Error:', error);
      Alert.alert('Export Error', 'Failed to export data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const clearLocalUserStorage = async (userId: string | null) => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const toRemove = keys.filter(
        (k) =>
          k === 'categories' ||
          k === 'offline_expenses_queue_v1' ||
          (userId &&
            (k.startsWith(`cache_expenses_${userId}_`) ||
              k === `categoryOrder_${userId}` ||
              k === `recurring_expenses_${userId}`))
      );
      if (toRemove.length > 0) {
        await AsyncStorage.multiRemove(toRemove);
      }
    } catch (err) {
      console.warn('Error clearing local user cache:', err);
    }
  };

  const handleLogOut = async () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            const storedUserId = await getValueFor('user_id');
            const { error } = await logoutUser();
            if (error) {
              console.error('Error signing out:', error);
              Alert.alert('Logout Error', 'Could not log out at this time.');
              return;
            }
            await clearLocalUserStorage(storedUserId);
            await deleteValueFor('user_id');
            await deleteValueFor('user_email');
            await clearExpenseWidgets();
            router.replace('/');
          },
        },
      ]
    );
  };

  const handleDeleteAccount = (): void => {
    setDeleteModalVisible(true);
  };

  const confirmDeleteAccount = async (): Promise<void> => {
    setDeleteModalVisible(false);
    Alert.alert(
      'Confirm Account Deletion',
      'Deleting your account is a permanent action. All your data will be lost. Are you absolutely sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            const storedUserId = await getValueFor('user_id');
            if (!storedUserId) {
              Alert.alert('Error', 'User ID not found. Cannot delete account.');
              return;
            }

            try {
              const { data: sessionData } = await supabase.auth.getSession();
              if (sessionData?.session) {
                const { error: fnError } = await supabase.functions.invoke('delete-account');
                if (fnError) {
                  throw new Error(fnError.message || 'Failed to delete account on server.');
                }
              } else {
                const { error: deleteExpensesError } = await deleteUserExpenses(storedUserId);
                if (deleteExpensesError) {
                  console.error('Error deleting user expenses:', deleteExpensesError.message);
                  Alert.alert('Deletion Error', 'Failed to delete associated expenses. Please try again.');
                  return;
                }

                const { error: deleteUserTableError } = await deleteUserAccount(storedUserId);
                if (deleteUserTableError) {
                  console.error('Error deleting user from users table:', deleteUserTableError.message);
                  Alert.alert('Deletion Error', 'Failed to delete user record. Please try again.');
                  return;
                }
              }

              await clearLocalUserStorage(storedUserId);
              await logoutUser().catch(() => {});
              await deleteValueFor('user_id');
              await deleteValueFor('user_email');
              await clearExpenseWidgets();
              Alert.alert('Account Deleted', 'Your account has been permanently deleted.');
              router.replace('/');
            } catch (error: any) {
              console.error('Unexpected error during account deletion:', error);
              Alert.alert('Deletion Error', error?.message || 'An unexpected error occurred during account deletion.');
            }
          },
        },
      ]
    );
  };

  const cancelDeleteAccount = (): void => {
    setDeleteModalVisible(false);
  };


  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Animated.View style={{ opacity: fadeAnim, width: '100%' }}>
          <Text style={styles.header}>Account Management</Text>

          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {userInfo.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
              </Text>
            </View>
          </View>

          {/* User Info */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>User Information</Text>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Name:</Text>
              <Text style={styles.infoValue}>{userInfo.name}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Email:</Text>
              <Text style={styles.infoValue}>{userInfo.email}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Member Since:</Text>
              <Text style={styles.infoValue}>{userInfo.memberSince}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>App Version:</Text>
              <Text style={styles.infoValue}>v{appConfig.expo.version}</Text>
            </View>
          </View>

          {/* Password */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Security</Text>
            <TouchableOpacity style={styles.button} onPress={handleChangePassword}>
              <Ionicons name="key-outline" size={20} color={stylePalette.onPrimary} />
              <Text style={styles.buttonText}>  Change Password</Text>
            </TouchableOpacity>
          </View>

          {currentUserId === MASTER_USER_ID && (
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>Master Admin</Text>
              <TouchableOpacity style={styles.button} onPress={openAdminPanel}>
                <Ionicons name="megaphone-outline" size={20} color={stylePalette.onPrimary} />
                <Text style={styles.buttonText}>  App Updates & Timed News</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Export Data */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Data Management</Text>
            <TouchableOpacity style={styles.button} onPress={() => setExportModalVisible(true)}>
              <Ionicons name="cloud-download-outline" size={20} color={stylePalette.onPrimary} />
              <Text style={styles.buttonText}>  Export My Data</Text>
            </TouchableOpacity>
          </View>

          {/* Other Options */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Other Options</Text>
            <TouchableOpacity
              style={styles.button}
              onPress={async () => {
                await AsyncStorage.setItem('spendify_reopen_tutorial_v1', 'true');
                router.back();
              }}
            >
              <Ionicons name="school-outline" size={20} color={stylePalette.onPrimary} />
              <Text style={styles.buttonText}>  View App Tutorial</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.button} onPress={handleLogOut}>
              <Ionicons name="log-out-outline" size={20} color={stylePalette.onPrimary} />
              <Text style={styles.buttonText}>  Logout</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.button, styles.deleteButton]} onPress={handleDeleteAccount}>
              <Ionicons name="trash-outline" size={20} color={stylePalette.textPrimary} />
              <Text style={[styles.buttonText, { color: '#fff' }]}>  Delete Account</Text>
            </TouchableOpacity>
          </View>

          {/* Delete Modal */}
          <Modal animationType="slide" transparent={true} visible={isDeleteModalVisible} onRequestClose={cancelDeleteAccount}>
            <View style={styles.centeredView}>
              <View style={styles.modalView}>
                <Text style={styles.modalText}>Are you sure you want to delete your account?</Text>
                <Text style={styles.modalSubText}>This action cannot be undone.</Text>
                <View style={styles.modalButtonContainer}>
                  <TouchableOpacity style={[styles.modalButton, styles.modalButtonCancel]} onPress={cancelDeleteAccount}>
                    <Text style={styles.buttonText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.modalButton, styles.modalButtonConfirm]} onPress={confirmDeleteAccount}>
                    <Text style={[styles.buttonText, {color: 'white'}]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* Export Modal */}
          <Modal
            animationType="slide"
            transparent={true}
            visible={isExportModalVisible}
            onRequestClose={() => setExportModalVisible(false)}
          >
            <View style={styles.centeredView}>
              <View style={styles.modalView}>
                <Text style={styles.modalText}>Export Data As</Text>
                {isLoading ? (
                  <ActivityIndicator size="large" color={stylePalette.textPrimary} />
                ) : (
                  <>
                    <View style={styles.modalButtonContainer}>
                      <TouchableOpacity
                        style={[styles.modalButton, styles.exportFormatButton]}
                        onPress={() => handleExportData('csv')}
                      >
                        <Text style={styles.buttonText}>CSV</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.modalButton, styles.exportFormatButton]}
                        onPress={() => handleExportData('json')}
                      >
                        <Text style={styles.buttonText}>JSON</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.modalButtonCancel, { marginTop: 20, width: '100%' }]}
                      onPress={() => setExportModalVisible(false)}
                    >
                      <Text style={styles.buttonText}>Cancel</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          </Modal>

          {/* In-App Change Password Modal */}
          <Modal
            animationType="slide"
            transparent={true}
            visible={isPasswordModalVisible}
            onRequestClose={() => setPasswordModalVisible(false)}
          >
            <View style={styles.centeredView}>
              <View style={[styles.modalView, { width: '88%', padding: 22 }]}>
                <Text style={styles.modalText}>Change Password</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Current password"
                  placeholderTextColor="#8E8E93"
                  secureTextEntry
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                />
                <TextInput
                  style={styles.input}
                  placeholder="New password (min 6 chars)"
                  placeholderTextColor="#8E8E93"
                  secureTextEntry
                  value={newPassword}
                  onChangeText={setNewPassword}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Confirm new password"
                  placeholderTextColor="#8E8E93"
                  secureTextEntry
                  value={confirmNewPassword}
                  onChangeText={setConfirmNewPassword}
                />
                {updatingPassword ? (
                  <ActivityIndicator size="large" color={stylePalette.textPrimary} />
                ) : (
                  <View style={styles.modalButtonContainer}>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.modalButtonCancel]}
                      onPress={() => setPasswordModalVisible(false)}
                    >
                      <Text style={styles.buttonText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.exportFormatButton]}
                      onPress={submitChangePassword}
                    >
                      <Text style={styles.buttonText}>Save</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          </Modal>

          {/* Master Admin Modal */}
          <Modal
            animationType="slide"
            transparent={true}
            visible={isAdminModalVisible}
            onRequestClose={() => setAdminModalVisible(false)}
          >
            <View style={styles.centeredView}>
              <View style={[styles.modalView, { width: '92%', maxHeight: '86%', padding: 18 }]}>
                <View style={styles.adminHeaderRow}>
                  <Text style={[styles.modalText, { marginBottom: 0 }]}>Master Admin</Text>
                  <TouchableOpacity onPress={() => setAdminModalVisible(false)}>
                    <Ionicons name="close" size={24} color={stylePalette.textPrimary} />
                  </TouchableOpacity>
                </View>

                <View style={styles.adminTabsRow}>
                  <TouchableOpacity
                    style={[styles.adminTabBtn, adminTab === 'update' && styles.adminTabActive]}
                    onPress={() => setAdminTab('update')}
                  >
                    <Text style={styles.adminTabText}>App Update</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.adminTabBtn, adminTab === 'news' && styles.adminTabActive]}
                    onPress={() => setAdminTab('news')}
                  >
                    <Text style={styles.adminTabText}>Timed News</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ width: '100%' }} showsVerticalScrollIndicator={false}>
                  {adminTab === 'update' ? (
                    <View style={{ gap: 8 }}>
                      <Text style={styles.adminLabel}>Minimum Required Version</Text>
                      <TextInput
                        style={styles.input}
                        value={minVersion}
                        onChangeText={setMinVersion}
                        placeholder="e.g. 2.9.2"
                        placeholderTextColor="#8E8E93"
                      />
                      <Text style={styles.adminLabel}>Latest Version</Text>
                      <TextInput
                        style={styles.input}
                        value={latestVersion}
                        onChangeText={setLatestVersion}
                        placeholder="e.g. 2.9.2"
                        placeholderTextColor="#8E8E93"
                      />
                      <View style={styles.adminSwitchRow}>
                        <Text style={styles.adminLabel}>Force Update (block old versions)</Text>
                        <Switch
                          value={forceUpdate}
                          onValueChange={setForceUpdate}
                          trackColor={{ false: '#27272A', true: '#FFFFFF' }}
                          thumbColor="#fff"
                        />
                      </View>
                      <Text style={styles.adminLabel}>Update Title</Text>
                      <TextInput
                        style={styles.input}
                        value={updateTitle}
                        onChangeText={setUpdateTitle}
                        placeholder="Update Available"
                        placeholderTextColor="#8E8E93"
                      />
                      <Text style={styles.adminLabel}>Update Message</Text>
                      <TextInput
                        style={[styles.input, { height: 70, textAlignVertical: 'top', paddingTop: 10 }]}
                        multiline
                        value={updateMessage}
                        onChangeText={setUpdateMessage}
                        placeholder="What's new or why update is required"
                        placeholderTextColor="#8E8E93"
                      />
                      <Text style={styles.adminLabel}>Download / Store URL</Text>
                      <TextInput
                        style={styles.input}
                        value={updateUrl}
                        onChangeText={setUpdateUrl}
                        placeholder="https://..."
                        placeholderTextColor="#8E8E93"
                        autoCapitalize="none"
                      />
                      <TouchableOpacity
                        style={styles.button}
                        onPress={handleSaveUpdateConfig}
                        disabled={adminBusy}
                      >
                        {adminBusy ? (
                          <ActivityIndicator color={stylePalette.onPrimary} />
                        ) : (
                          <Text style={styles.buttonText}>Save Update Config</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={{ gap: 8 }}>
                      <Text style={styles.adminLabel}>Title (e.g. Merry Christmas!)</Text>
                      <TextInput
                        style={styles.input}
                        value={newsTitle}
                        onChangeText={setNewsTitle}
                        placeholder="Announcement title"
                        placeholderTextColor="#8E8E93"
                      />
                      <Text style={styles.adminLabel}>Message</Text>
                      <TextInput
                        style={[styles.input, { height: 74, textAlignVertical: 'top', paddingTop: 10 }]}
                        multiline
                        value={newsMessage}
                        onChangeText={setNewsMessage}
                        placeholder="Message shown to users"
                        placeholderTextColor="#8E8E93"
                      />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.adminLabel}>Badge</Text>
                          <TextInput
                            style={styles.input}
                            value={newsBadge}
                            onChangeText={setNewsBadge}
                            placeholder="Holiday / News"
                            placeholderTextColor="#8E8E93"
                          />
                        </View>
                        <View style={{ width: 90 }}>
                          <Text style={styles.adminLabel}>Days</Text>
                          <TextInput
                            style={styles.input}
                            value={newsDays}
                            onChangeText={setNewsDays}
                            keyboardType="numeric"
                            placeholder="7"
                            placeholderTextColor="#8E8E93"
                          />
                        </View>
                      </View>
                      <Text style={styles.adminLabel}>Optional Button Label & URL</Text>
                      <TextInput
                        style={styles.input}
                        value={newsCtaLabel}
                        onChangeText={setNewsCtaLabel}
                        placeholder="Button label (optional)"
                        placeholderTextColor="#8E8E93"
                      />
                      <TextInput
                        style={styles.input}
                        value={newsCtaUrl}
                        onChangeText={setNewsCtaUrl}
                        placeholder="https://... (optional)"
                        placeholderTextColor="#8E8E93"
                        autoCapitalize="none"
                      />
                      <TouchableOpacity
                        style={styles.button}
                        onPress={handlePublishAnnouncement}
                        disabled={adminBusy}
                      >
                        {adminBusy ? (
                          <ActivityIndicator color={stylePalette.onPrimary} />
                        ) : (
                          <Text style={styles.buttonText}>Publish Timed News</Text>
                        )}
                      </TouchableOpacity>

                      {announcements.length > 0 && (
                        <View style={{ marginTop: 14, gap: 8 }}>
                          <Text style={styles.adminLabel}>Recent Announcements</Text>
                          {announcements.map((item) => (
                            <View key={item.id} style={styles.adminNewsRow}>
                              <View style={{ flex: 1, marginRight: 8 }}>
                                <Text style={styles.adminNewsTitle} numberOfLines={1}>
                                  {item.title}
                                </Text>
                                <Text style={styles.adminNewsMeta}>
                                  {item.badge} · Ends {new Date(item.ends_at).toLocaleDateString()}
                                </Text>
                              </View>
                              <Switch
                                value={item.is_active}
                                onValueChange={() => handleToggleAnnouncement(item)}
                                trackColor={{ false: '#27272A', true: '#FFFFFF' }}
                                thumbColor="#fff"
                              />
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  )}
                </ScrollView>
              </View>
            </View>
          </Modal>

        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default Account;

// Stylesheet remains the same
const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.bg, // Background color
  },
  container: {
    flexGrow: 1,
    padding: 20,
    alignItems: 'center',
  },
  header: {
    fontSize: 32,
    fontWeight: 'bold',
    color: palette.textPrimary, // Accent color
    marginBottom: 30,
    marginTop: 20,
    textAlign: 'center',
  },
  section: {
    width: '100%',
    backgroundColor: palette.surface, // Slightly lighter background for sections
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  sectionHeader: {
    fontSize: 22,
    fontWeight: 'bold',
    color: palette.textPrimary, // Accent color
    marginBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(10, 199, 184, 0.3)', // Semi-transparent accent color
    paddingBottom: 10,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: palette.separator,
  },
  infoLabel: {
    fontSize: 16,
    color: palette.textSecondary, // Lighter text for labels
    fontWeight: '600',
  },
  infoValue: {
    fontSize: 16,
    color: palette.textPrimary, // White text for values
    flexShrink: 1, // Allow text to wrap
    textAlign: 'right',
  },
  input: {
    width: '100%',
    height: 50,
    backgroundColor: palette.surfaceElevated, // Input background
    borderRadius: 10,
    paddingHorizontal: 15,
    fontSize: 16,
    color: palette.textPrimary,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#FFFFFF', // Accent color border
  },
  button: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    height: 50,
    backgroundColor: palette.primary,
    borderRadius: 10,
    marginTop: 10,
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 5,
  },
  buttonText: {
    color: palette.onPrimary, // Text color matching background
    fontSize: 18,
    fontWeight: 'bold',
  },
  deleteButton: {
    backgroundColor: '#e74c3c', // Red color for delete action
    marginTop: 20,
    borderColor: '#c0392b',
    borderWidth: 1,
  },
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)', // Semi-transparent background for modal overlay
  },
  modalView: {
    margin: 20,
    backgroundColor: palette.surface, // Section background for modal
    borderRadius: 20,
    padding: 35,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
    width: '80%',
  },
  modalText: {
    marginBottom: 15,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: 'bold',
    color: palette.textPrimary,
  },
  modalSubText: {
    marginBottom: 20,
    textAlign: 'center',
    fontSize: 16,
    color: palette.textSecondary,
  },
  modalButtonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
  },
  modalButton: {
    borderRadius: 10,
    padding: 15,
    elevation: 2,
    width: '45%',
    alignItems: 'center',
  },
  modalButtonCancel: {
    backgroundColor: '#7f8c8d', // Grey for cancel
  },
  modalButtonConfirm: {
    backgroundColor: '#e74c3c', // Red for confirm delete
  },
  exportFormatButton: {
    backgroundColor: palette.primary,
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: palette.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  avatarText: {
    fontSize: 28,
    color: palette.textPrimary,
    fontWeight: 'bold',
  },
  adminHeaderRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  adminTabsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
    marginBottom: 14,
  },
  adminTabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: palette.surfaceElevated,
    alignItems: 'center',
  },
  adminTabActive: {
    backgroundColor: palette.primary,
  },
  adminTabText: {
    color: palette.textSecondary,
    fontWeight: 'bold',
    fontSize: 13,
  },
  adminLabel: {
    color: palette.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 2,
  },
  adminSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  adminNewsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    borderRadius: 10,
    padding: 10,
  },
  adminNewsTitle: {
    color: palette.textPrimary,
    fontSize: 13,
    fontWeight: 'bold',
  },
  adminNewsMeta: {
    color: palette.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
}));
