import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabaseClient';
import appConfig from '../app.json';

export const MASTER_USER_ID = '9da163ae-2945-4e4b-84ec-75341ae31cb0';

export interface RemoteUpdateConfig {
  id?: number;
  min_version: string;
  latest_version: string;
  force_update: boolean;
  update_url: string;
  update_title: string;
  update_message: string;
  updated_at?: string;
}

export interface AppAnnouncement {
  id: string;
  title: string;
  message: string;
  badge: string;
  cta_label?: string | null;
  cta_url?: string | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  created_at?: string;
}

export function getCurrentAppVersion(): string {
  return appConfig?.expo?.version || '1.0.0';
}

/**
 * Compares two semver strings (e.g. "2.9.1" vs "2.10.0").
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: string, b: string): number {
  const pa = String(a || '0').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

export async function fetchRemoteUpdateConfig(): Promise<RemoteUpdateConfig | null> {
  try {
    const { data, error } = await supabase
      .from('app_remote_config')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) return null;
    return data as RemoteUpdateConfig;
  } catch {
    return null;
  }
}

export async function upsertRemoteUpdateConfig(
  config: Omit<RemoteUpdateConfig, 'id' | 'updated_at'>
): Promise<RemoteUpdateConfig> {
  const payload = {
    id: 1,
    min_version: config.min_version.trim(),
    latest_version: config.latest_version.trim(),
    force_update: Boolean(config.force_update),
    update_url: config.update_url.trim(),
    update_title: config.update_title.trim() || 'Update Available',
    update_message:
      config.update_message.trim() || 'A new version of Spendify is available.',
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('app_remote_config')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as RemoteUpdateConfig;
}

export async function fetchActiveAnnouncements(): Promise<AppAnnouncement[]> {
  try {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('app_announcements')
      .select('*')
      .eq('is_active', true)
      .lte('starts_at', nowIso)
      .gte('ends_at', nowIso)
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data as AppAnnouncement[];
  } catch {
    return [];
  }
}

export async function fetchAllAnnouncementsAdmin(): Promise<AppAnnouncement[]> {
  const { data, error } = await supabase
    .from('app_announcements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) throw new Error(error.message);
  return (data || []) as AppAnnouncement[];
}

export async function createAnnouncement(input: {
  title: string;
  message: string;
  badge: string;
  starts_at: string;
  ends_at: string;
  cta_label?: string;
  cta_url?: string;
}): Promise<AppAnnouncement> {
  const { data, error } = await supabase
    .from('app_announcements')
    .insert([
      {
        title: input.title.trim(),
        message: input.message.trim(),
        badge: input.badge.trim() || 'News',
        starts_at: input.starts_at,
        ends_at: input.ends_at,
        cta_label: input.cta_label?.trim() || null,
        cta_url: input.cta_url?.trim() || null,
        is_active: true,
      },
    ])
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as AppAnnouncement;
}

export async function toggleAnnouncementActive(
  id: string,
  isActive: boolean
): Promise<void> {
  const { error } = await supabase
    .from('app_announcements')
    .update({ is_active: isActive })
    .eq('id', id);

  if (error) throw new Error(error.message);
}

export async function isAnnouncementDismissed(id: string): Promise<boolean> {
  const val = await AsyncStorage.getItem(`dismissed_announcement_${id}`);
  return val === '1';
}

export async function dismissAnnouncement(id: string): Promise<void> {
  await AsyncStorage.setItem(`dismissed_announcement_${id}`, '1');
}

export async function isOptionalUpdateDismissed(version: string): Promise<boolean> {
  const val = await AsyncStorage.getItem(`dismissed_update_${version}`);
  return val === '1';
}

export async function dismissOptionalUpdate(version: string): Promise<void> {
  await AsyncStorage.setItem(`dismissed_update_${version}`, '1');
}
