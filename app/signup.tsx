import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Pressable,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import React, { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { signUpUser } from '../utils/auth';
import { router } from 'expo-router';
import Theme from '@/constants/theme';

const SignUp = () => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignUp = async () => {
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail || !password) {
      Alert.alert('Missing Fields', 'Please fill in your name, email, and password.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak Password', 'Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await signUpUser(trimmedEmail, password, trimmedName);
      router.replace('/');
    } catch (error: any) {
      Alert.alert('Sign Up Failed', error?.message || 'Unable to create account.');
    } finally {
      setIsSubmitting(false);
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
          <Text style={styles.title}>Create account</Text>
          <Text style={styles.subtitle}>
            Start tracking daily expenses and budgets in under a minute.
          </Text>
        </View>

        <View style={styles.formContainer}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Full name</Text>
            <View
              style={[
                styles.inputContainer,
                focusedField === 'name' && styles.inputContainerFocused,
              ]}
            >
              <Ionicons
                name="person-outline"
                size={18}
                color={focusedField === 'name' ? stylePalette.textPrimary : stylePalette.textMuted}
                style={styles.icon}
              />
              <TextInput
                style={styles.input}
                placeholder="Your name"
                placeholderTextColor={stylePalette.textMuted}
                onFocus={() => setFocusedField('name')}
                onBlur={() => setFocusedField(null)}
                onChangeText={setFullName}
                value={fullName}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Email</Text>
            <View
              style={[
                styles.inputContainer,
                focusedField === 'email' && styles.inputContainerFocused,
              ]}
            >
              <Ionicons
                name="mail-outline"
                size={18}
                color={focusedField === 'email' ? stylePalette.textPrimary : stylePalette.textMuted}
                style={styles.icon}
              />
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor={stylePalette.textMuted}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
                onChangeText={setEmail}
                value={email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Password</Text>
            <View
              style={[
                styles.inputContainer,
                focusedField === 'password' && styles.inputContainerFocused,
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={
                  focusedField === 'password' ? stylePalette.textPrimary : stylePalette.textMuted
                }
                style={styles.icon}
              />
              <TextInput
                style={styles.input}
                placeholder="At least 6 characters"
                placeholderTextColor={stylePalette.textMuted}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField(null)}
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

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Confirm password</Text>
            <View
              style={[
                styles.inputContainer,
                focusedField === 'confirm' && styles.inputContainerFocused,
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={
                  focusedField === 'confirm' ? stylePalette.textPrimary : stylePalette.textMuted
                }
                style={styles.icon}
              />
              <TextInput
                style={styles.input}
                placeholder="Repeat your password"
                placeholderTextColor={stylePalette.textMuted}
                onFocus={() => setFocusedField('confirm')}
                onBlur={() => setFocusedField(null)}
                onChangeText={setConfirmPassword}
                value={confirmPassword}
                secureTextEntry={!showConfirmPassword}
              />
              <TouchableOpacity
                onPress={() => setShowConfirmPassword((prev) => !prev)}
                style={styles.eyeButton}
                hitSlop={8}
              >
                <Ionicons
                  name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={stylePalette.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>

          <Pressable
            style={[styles.signUpButton, isSubmitting && styles.buttonDisabled]}
            onPress={handleSignUp}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color={stylePalette.onPrimary} />
            ) : (
              <Text style={styles.buttonText}>Create account</Text>
            )}
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <Pressable onPress={() => router.replace('/')} hitSlop={8}>
            <Text style={styles.signUpTextHighlight}>Sign in</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default SignUp;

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
    marginBottom: 36,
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
    marginBottom: 26,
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
    gap: 14,
  },
  fieldGroup: {
    gap: 7,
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
  signUpButton: {
    backgroundColor: palette.primary,
    borderRadius: Theme.radius.md,
    height: 52,
    marginTop: 10,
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
    marginTop: 26,
  },
  footerText: {
    color: palette.textSecondary,
    fontSize: 14,
    fontFamily: Theme.fonts.regular,
  },
  signUpTextHighlight: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: Theme.fonts.semiBold,
  },
}));
