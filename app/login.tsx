import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Pressable,
  Alert,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import React, { useState, useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { loginUser } from '../utils/auth';
import { supabase } from '../utils/supabaseClient';
import { getValueFor } from '../utils/secureStore';
import RemoteAnnouncementModal from './components/RemoteAnnouncementModal';
import Theme from '@/constants/theme';

const Login = () => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetStep, setResetStep] = useState<'email' | 'otp'>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // Auto Login
  useEffect(() => {
    const checkLoggedIn = async () => {
      const storedEmail = await getValueFor('user_email');
      const storedUserId = await getValueFor('user_id');

      if (storedEmail && storedUserId) {
        router.replace('/user');
      }
    };

    checkLoggedIn();
  }, []);

  const handleLogin = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      Alert.alert('Missing Fields', 'Please enter both email and password.');
      return;
    }
    setIsSubmitting(true);
    try {
      await loginUser(trimmedEmail, password);
      router.replace('/user');
    } catch (error: any) {
      Alert.alert('Login Failed', error?.message || 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = () => {
    setResetEmail(email.trim());
    setResetCode('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setResetStep('email');
    setResetModalVisible(true);
  };

  const handleSendResetCode = async () => {
    const targetEmail = resetEmail.trim();
    if (!targetEmail) {
      Alert.alert('Enter Email', 'Please enter your account email.');
      return;
    }
    setResetBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail);
      if (error) throw error;
      setResetStep('otp');
      Alert.alert(
        'Code Sent',
        `We sent a 6-digit recovery code to ${targetEmail}. Check your inbox (and spam folder).`
      );
    } catch (err: any) {
      Alert.alert('Reset Failed', err?.message || 'Could not send recovery code.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleVerifyAndReset = async () => {
    const targetEmail = resetEmail.trim();
    const token = resetCode.trim();
    if (!token) {
      Alert.alert('Enter Code', 'Please enter the 6-digit code from your email.');
      return;
    }
    if (resetNewPassword.length < 6) {
      Alert.alert('Weak Password', 'New password must be at least 6 characters.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      Alert.alert('Mismatch', 'Passwords do not match.');
      return;
    }

    setResetBusy(true);
    try {
      const { error: otpError } = await supabase.auth.verifyOtp({
        email: targetEmail,
        token,
        type: 'recovery',
      });
      if (otpError) throw otpError;

      const { error: updateErr } = await supabase.auth.updateUser({
        password: resetNewPassword,
      });
      if (updateErr) throw updateErr;

      await supabase.auth.signOut().catch(() => {});
      setResetModalVisible(false);
      setEmail(targetEmail);
      setPassword('');
      Alert.alert('Password Reset', 'Your password has been updated. You can now log in.');
    } catch (err: any) {
      Alert.alert('Reset Failed', err?.message || 'Invalid or expired code.');
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandRow}>
          <Text style={styles.brandName}>Spendify</Text>
        </View>

        <View style={styles.headerBlock}>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>
            Sign in to track spending, budgets, and shared balances.
          </Text>
        </View>

        <View style={styles.formContainer}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Email</Text>
            <View style={[styles.inputContainer, emailFocused && styles.inputContainerFocused]}>
              <Ionicons
                name="mail-outline"
                size={18}
                color={emailFocused ? stylePalette.textPrimary : stylePalette.textMuted}
                style={styles.icon}
              />
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor={stylePalette.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => setEmailFocused(false)}
                onChangeText={setEmail}
                value={email}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Password</Text>
              <TouchableOpacity onPress={handleForgotPassword} hitSlop={8}>
                <Text style={styles.forgotPasswordText}>Forgot password?</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.inputContainer, passwordFocused && styles.inputContainerFocused]}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={passwordFocused ? stylePalette.textPrimary : stylePalette.textMuted}
                style={styles.icon}
              />
              <TextInput
                style={styles.input}
                placeholder="Enter your password"
                placeholderTextColor={stylePalette.textMuted}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                onChangeText={setPassword}
                value={password}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword((prev) => !prev)}
                style={styles.eyeButton}
                hitSlop={8}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={stylePalette.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.loginButton, isSubmitting && styles.buttonDisabled]}
            onPress={handleLogin}
            activeOpacity={0.85}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color={stylePalette.onPrimary} />
            ) : (
              <Text style={styles.buttonText}>Sign in</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>New to Spendify? </Text>
          <Pressable onPress={() => router.push('/signup')} hitSlop={8}>
            <Text style={styles.signUpText}>Create account</Text>
          </Pressable>
        </View>
      </ScrollView>

      <RemoteAnnouncementModal />

      {/* Forgot Password OTP Modal */}
      <Modal
        visible={resetModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setResetModalVisible(false)}
      >
        <View style={styles.resetOverlay}>
          <View style={styles.resetCard}>
            <View style={styles.resetHeader}>
              <Text style={styles.resetTitle}>Reset password</Text>
              <TouchableOpacity
                onPress={() => setResetModalVisible(false)}
                hitSlop={8}
                style={styles.resetCloseBtn}
              >
                <Ionicons name="close" size={18} color={stylePalette.textSecondary} />
              </TouchableOpacity>
            </View>

            {resetStep === 'email' ? (
              <>
                <Text style={styles.resetSub}>
                  Enter your account email to receive a 6-digit recovery code.
                </Text>
                <TextInput
                  style={styles.resetInput}
                  placeholder="Account email"
                  placeholderTextColor={stylePalette.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={resetEmail}
                  onChangeText={setResetEmail}
                />
                {resetBusy ? (
                  <ActivityIndicator size="small" color={stylePalette.primary} style={{ marginVertical: 12 }} />
                ) : (
                  <View style={styles.resetBtnRow}>
                    <TouchableOpacity
                      style={styles.resetCancelBtn}
                      onPress={() => setResetModalVisible(false)}
                    >
                      <Text style={styles.resetCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.resetPrimaryBtn}
                      onPress={handleSendResetCode}
                    >
                      <Text style={styles.resetPrimaryText}>Send code</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            ) : (
              <>
                <Text style={styles.resetSub}>
                  Enter the 6-digit code sent to {resetEmail} and choose a new password.
                </Text>
                <TextInput
                  style={styles.resetInput}
                  placeholder="6-digit code"
                  placeholderTextColor={stylePalette.textMuted}
                  keyboardType="number-pad"
                  value={resetCode}
                  onChangeText={setResetCode}
                />
                <TextInput
                  style={styles.resetInput}
                  placeholder="New password (min 6 chars)"
                  placeholderTextColor={stylePalette.textMuted}
                  secureTextEntry
                  value={resetNewPassword}
                  onChangeText={setResetNewPassword}
                />
                <TextInput
                  style={styles.resetInput}
                  placeholder="Confirm new password"
                  placeholderTextColor={stylePalette.textMuted}
                  secureTextEntry
                  value={resetConfirmPassword}
                  onChangeText={setResetConfirmPassword}
                />
                {resetBusy ? (
                  <ActivityIndicator size="small" color={stylePalette.primary} style={{ marginVertical: 12 }} />
                ) : (
                  <>
                    <View style={styles.resetBtnRow}>
                      <TouchableOpacity
                        style={styles.resetCancelBtn}
                        onPress={() => setResetStep('email')}
                      >
                        <Text style={styles.resetCancelText}>Back</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.resetPrimaryBtn}
                        onPress={handleVerifyAndReset}
                      >
                        <Text style={styles.resetPrimaryText}>Update password</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity onPress={handleSendResetCode} style={styles.resendBtn}>
                      <Text style={styles.resendText}>Resend code</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

export default Login;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 40,
    gap: 10,
  },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    color: palette.textPrimary,
    fontSize: 20,
    fontFamily: Theme.fonts.bold,
    letterSpacing: -0.4,
  },
  headerBlock: {
    marginBottom: 28,
  },
  title: {
    color: palette.textPrimary,
    fontSize: 30,
    fontFamily: Theme.fonts.bold,
    letterSpacing: -0.6,
    marginBottom: 8,
  },
  subtitle: {
    color: palette.textSecondary,
    fontSize: 15,
    fontFamily: Theme.fonts.regular,
    lineHeight: 22,
  },
  formContainer: {
    gap: 16,
  },
  fieldGroup: {
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: Theme.fonts.semiBold,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceElevated,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: palette.separator,
    height: 52,
    paddingHorizontal: 14,
  },
  inputContainerFocused: {
    borderColor: palette.primary,
    backgroundColor: palette.surface,
  },
  icon: {
    marginRight: 10,
  },
  eyeButton: {
    marginLeft: 8,
    padding: 4,
  },
  input: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: Theme.fonts.regular,
    height: '100%',
  },
  forgotPasswordText: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: Theme.fonts.semiBold,
  },
  loginButton: {
    backgroundColor: palette.primary,
    borderRadius: Theme.radius.md,
    height: 52,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: palette.onPrimary,
    fontFamily: Theme.fonts.bold,
    fontSize: 15,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 28,
  },
  footerText: {
    color: palette.textSecondary,
    fontSize: 14,
    fontFamily: Theme.fonts.regular,
  },
  signUpText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: Theme.fonts.semiBold,
  },
  resetOverlay: {
    flex: 1,
    backgroundColor: palette.surfaceOverlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  resetCard: {
    width: '100%',
    backgroundColor: palette.surface,
    borderRadius: Theme.radius.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: palette.separator,
    gap: 12,
  },
  resetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetTitle: {
    color: palette.textPrimary,
    fontSize: 19,
    fontFamily: Theme.fonts.bold,
    letterSpacing: -0.3,
  },
  resetSub: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: Theme.fonts.regular,
    lineHeight: 19,
  },
  resetInput: {
    width: '100%',
    height: 48,
    backgroundColor: palette.surfaceElevated,
    borderRadius: Theme.radius.md,
    borderWidth: 1,
    borderColor: palette.separator,
    paddingHorizontal: 14,
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: Theme.fonts.regular,
  },
  resetBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  resetCancelBtn: {
    flex: 1,
    backgroundColor: palette.surfaceElevated,
    borderRadius: Theme.radius.md,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: palette.separator,
  },
  resetCancelText: {
    color: palette.textPrimary,
    fontFamily: Theme.fonts.semiBold,
    fontSize: 14,
  },
  resetPrimaryBtn: {
    flex: 1,
    backgroundColor: palette.primary,
    borderRadius: Theme.radius.md,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetPrimaryText: {
    color: palette.onPrimary,
    fontFamily: Theme.fonts.bold,
    fontSize: 14,
  },
  resendBtn: {
    marginTop: 4,
    paddingVertical: 6,
  },
  resendText: {
    color: palette.textPrimary,
    textAlign: 'center',
    fontSize: 13,
    fontFamily: Theme.fonts.semiBold,
  },
}));
