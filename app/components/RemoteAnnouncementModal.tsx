import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AppAnnouncement,
  RemoteUpdateConfig,
  compareSemver,
  dismissAnnouncement,
  dismissOptionalUpdate,
  fetchActiveAnnouncements,
  fetchRemoteUpdateConfig,
  getCurrentAppVersion,
  isAnnouncementDismissed,
  isOptionalUpdateDismissed,
} from '@/utils/appConfigRemote';

const RemoteAnnouncementModal: React.FC = () => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [updateConfig, setUpdateConfig] = useState<RemoteUpdateConfig | null>(null);
  const [isForcedUpdate, setIsForcedUpdate] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  const [announcement, setAnnouncement] = useState<AppAnnouncement | null>(null);
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);

  useEffect(() => {
    let mounted = true;
    const checkRemote = async () => {
      const currentVersion = getCurrentAppVersion();
      const cfg = await fetchRemoteUpdateConfig();

      if (mounted && cfg) {
        const needsForce =
          Boolean(cfg.force_update) &&
          compareSemver(currentVersion, cfg.min_version) < 0;

        if (needsForce) {
          setUpdateConfig(cfg);
          setIsForcedUpdate(true);
          setShowUpdateModal(true);
          return; // Force update takes priority over announcements
        }

        const hasOptional = compareSemver(currentVersion, cfg.latest_version) < 0;
        if (hasOptional) {
          const dismissed = await isOptionalUpdateDismissed(cfg.latest_version);
          if (!dismissed && mounted) {
            setUpdateConfig(cfg);
            setIsForcedUpdate(false);
            setShowUpdateModal(true);
            return;
          }
        }
      }

      const activeList = await fetchActiveAnnouncements();
      for (const item of activeList) {
        const dismissed = await isAnnouncementDismissed(item.id);
        if (!dismissed && mounted) {
          setAnnouncement(item);
          setShowAnnouncementModal(true);
          break;
        }
      }
    };

    checkRemote();
    return () => {
      mounted = false;
    };
  }, []);

  const openUrl = async (url?: string | null) => {
    if (!url) return;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Cannot Open Link', url);
      }
    } catch {
      Alert.alert('Error', 'Unable to open the link.');
    }
  };

  const handleDismissUpdate = async () => {
    if (isForcedUpdate) return;
    if (updateConfig?.latest_version) {
      await dismissOptionalUpdate(updateConfig.latest_version);
    }
    setShowUpdateModal(false);
  };

  const handleDismissAnnouncement = async () => {
    if (announcement) {
      await dismissAnnouncement(announcement.id);
    }
    setShowAnnouncementModal(false);
  };

  return (
    <>
      {/* Force / Optional Update Modal */}
      <Modal
        visible={showUpdateModal && Boolean(updateConfig)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isForcedUpdate) handleDismissUpdate();
        }}
      >
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={[styles.iconCircle, isForcedUpdate && styles.iconCircleWarn]}>
              <Ionicons
                name={isForcedUpdate ? 'cloud-download' : 'sparkles'}
                size={28}
                color={isForcedUpdate ? '#FF8A8A' : '#FFFFFF'}
              />
            </View>
            <Text style={styles.badgeText}>
              {isForcedUpdate ? 'REQUIRED UPDATE' : `NEW VERSION v${updateConfig?.latest_version}`}
            </Text>
            <Text style={styles.title}>
              {updateConfig?.update_title || 'Update Available'}
            </Text>
            <Text style={styles.message}>
              {updateConfig?.update_message ||
                'A newer version of Spendify is available with fixes and improvements.'}
            </Text>

            <View style={styles.btnRow}>
              {!isForcedUpdate && (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={handleDismissUpdate}
                >
                  <Text style={styles.secondaryBtnText}>Later</Text>
                </TouchableOpacity>
              )}
              {Boolean(updateConfig?.update_url) && (
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => openUrl(updateConfig?.update_url)}
                >
                  <Text style={styles.primaryBtnText}>Update Now</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Timed News / Seasonal Announcement Modal */}
      <Modal
        visible={showAnnouncementModal && Boolean(announcement)}
        transparent
        animationType="fade"
        onRequestClose={handleDismissAnnouncement}
      >
        <View style={styles.overlay}>
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <Ionicons name="megaphone-outline" size={26} color={stylePalette.textPrimary} />
            </View>
            <Text style={styles.badgeText}>
              {(announcement?.badge || 'NEWS').toUpperCase()}
            </Text>
            <Text style={styles.title}>{announcement?.title}</Text>
            <Text style={styles.message}>{announcement?.message}</Text>

            <View style={styles.btnRow}>
              {announcement?.cta_url && (
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => openUrl(announcement.cta_url)}
                >
                  <Text style={styles.secondaryBtnText}>
                    {announcement.cta_label || 'Learn More'}
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleDismissAnnouncement}
              >
                <Text style={styles.primaryBtnText}>Got it</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

export default RemoteAnnouncementModal;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 6, 15, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    backgroundColor: palette.surface,
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 10,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(10, 199, 184, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  iconCircleWarn: {
    backgroundColor: 'rgba(255, 107, 107, 0.16)',
  },
  badgeText: {
    color: palette.textPrimary,
    fontSize: 11,
    fontFamily: 'InterBold',
    letterSpacing: 1,
  },
  title: {
    color: palette.textPrimary,
    fontSize: 20,
    fontFamily: 'InterBold',
    textAlign: 'center',
  },
  message: {
    color: palette.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 6,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: palette.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: palette.onPrimary,
    fontSize: 14,
    fontFamily: 'InterBold',
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: palette.surface,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
}));
