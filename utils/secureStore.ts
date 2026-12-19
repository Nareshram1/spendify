import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Define types for the function parameters
export async function save(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value);
}

export async function getValueFor(key: string): Promise<string | null> {
  const result = await SecureStore.getItemAsync(key);
  return result;
}

export async function deleteValueFor(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
}

export async function saveCategory(key: string, data: { id: any; name: any }[]) {
  await AsyncStorage.setItem(key, JSON.stringify(data));
  // Clean up any legacy SecureStore entry to avoid 2KB limit warnings
  await SecureStore.deleteItemAsync(key).catch(() => {});
}