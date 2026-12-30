import AsyncStorage from '@react-native-async-storage/async-storage';

const SOUND_ENABLED_KEY = 'spendify_sound_enabled_v1';

let cachedEnabled: boolean | null = null;
const listeners = new Set<(enabled: boolean) => void>();

export async function isSoundEnabled(): Promise<boolean> {
  if (cachedEnabled !== null) return cachedEnabled;
  try {
    const raw = await AsyncStorage.getItem(SOUND_ENABLED_KEY);
    cachedEnabled = raw === null ? true : raw === 'true';
  } catch {
    cachedEnabled = true;
  }
  return cachedEnabled;
}

export async function setSoundEnabled(enabled: boolean): Promise<void> {
  cachedEnabled = enabled;
  listeners.forEach((cb) => cb(enabled));
  try {
    await AsyncStorage.setItem(SOUND_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage failures
  }
}

export function subscribeSoundEnabled(cb: (enabled: boolean) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
