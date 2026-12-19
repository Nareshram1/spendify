import { StyleSheet, Text, View, Image, TextInput, TouchableOpacity, Pressable, Alert, Modal, ActivityIndicator } from 'react-native'
import React, { useState,useEffect } from 'react'
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { loginUser } from '../utils/auth';
import { supabase } from '../utils/supabaseClient';
import { save, getValueFor } from '../utils/secureStore';
import { StatusBar } from 'expo-status-bar';
import RemoteAnnouncementModal from './components/RemoteAnnouncementModal';
const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
          // Auto-login if user data is stored
          router.replace('/user'); // Replace 'Home' with your home screen component
        }
      };
  
      checkLoggedIn();
    }, []);
    // type User={
    //   email:string,
    //   user_id:string
    // }
    const handleLogin = async () => {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        Alert.alert('Missing Fields', 'Please enter both email and password.');
        return;
      }
      try {
        await loginUser(trimmedEmail, password);
        router.replace('/user');
      } catch (error: any) {
        Alert.alert('Login Failed', error?.message || 'Unable to sign in.');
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
    <View style={styles.container}>
      <StatusBar backgroundColor='#171223'/>
      {/* Top IlLustration */}
      <Image
        style={styles.image}
        source={require('../assets/images/login_b.png')}
      />
        
      <Text style={styles.mainText}>Login</Text>
      <Text style={styles.secondaryText}>Please sign in to continue</Text>
      
      {/* Form */}
      <View style={styles.formContainer}>
        {/* Email */}
        <View style={[styles.inputContainer, emailFocused && styles.inputContainerFocused]}>
          <Ionicons name="mail" size={24} color="white" style={styles.icon} />
          <TextInput
            style={[styles.input, emailFocused && styles.inputFocused]}
            placeholder="Email"
            placeholderTextColor="white"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            onFocus={() => setEmailFocused(true)}
            onBlur={() => setEmailFocused(false)}
            onChangeText={setEmail}
            value={email}
          />
        </View>
        {/* Password */}
        <View style={[styles.inputContainer, passwordFocused && styles.inputContainerFocused]}>
          <Ionicons name="lock-closed" size={24} color="white" style={styles.icon} />
          <TextInput
            style={[styles.input, passwordFocused && styles.inputFocused]}
            placeholder="Password"
            placeholderTextColor="white" 
            onFocus={() => setPasswordFocused(true)}
            onBlur={() => setPasswordFocused(false)}
            onChangeText={setPassword}
            value={password}
            secureTextEntry={!showPassword}
          />
          <TouchableOpacity
            onPress={() => setShowPassword((prev) => !prev)}
            style={styles.icon}
            hitSlop={8}
          >
            <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={22} color="white" />
          </TouchableOpacity>
        </View>
        {/* Login Button */}
        <TouchableOpacity style={styles.loginButton} onPress={()=>{handleLogin()}}>
          <Text style={styles.buttonText}>Login</Text>
        </TouchableOpacity>
        {/* Forgot Password Text */}
        <TouchableOpacity onPress={handleForgotPassword}>
          <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
        </TouchableOpacity>
      </View>

      {/* Sign Up Link */}
      {/* <TouchableOpacity style={styles.signUpLink} onPress={handleSignUpRoute}> */}
      <Pressable onPress={() => router.push('/signup')}>
        <Text style={styles.signUpText}>Don't have an account? Sign Up</Text>
      </Pressable>
      <RemoteAnnouncementModal />

      {/* Forgot Password OTP Modal */}
      <Modal
        visible={resetModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setResetModalVisible(false)}
      >
        <View style={styles.resetOverlay}>
          <View style={styles.resetCard}>
            <Text style={styles.resetTitle}>Reset Password</Text>
            {resetStep === 'email' ? (
              <>
                <Text style={styles.resetSub}>
                  Enter your account email to receive a 6-digit recovery code.
                </Text>
                <TextInput
                  style={styles.resetInput}
                  placeholder="Account email"
                  placeholderTextColor="#9E99B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={resetEmail}
                  onChangeText={setResetEmail}
                />
                {resetBusy ? (
                  <ActivityIndicator size="large" color="#0ac7b8" />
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
                      <Text style={styles.resetPrimaryText}>Send Code</Text>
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
                  placeholderTextColor="#9E99B8"
                  keyboardType="number-pad"
                  value={resetCode}
                  onChangeText={setResetCode}
                />
                <TextInput
                  style={styles.resetInput}
                  placeholder="New password (min 6 chars)"
                  placeholderTextColor="#9E99B8"
                  secureTextEntry
                  value={resetNewPassword}
                  onChangeText={setResetNewPassword}
                />
                <TextInput
                  style={styles.resetInput}
                  placeholder="Confirm new password"
                  placeholderTextColor="#9E99B8"
                  secureTextEntry
                  value={resetConfirmPassword}
                  onChangeText={setResetConfirmPassword}
                />
                {resetBusy ? (
                  <ActivityIndicator size="large" color="#0ac7b8" />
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
                        <Text style={styles.resetPrimaryText}>Reset Password</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity onPress={handleSendResetCode} style={{ marginTop: 4 }}>
                      <Text style={{ color: '#0ac7b8', textAlign: 'center', fontSize: 13, fontWeight: '600' }}>
                        Resend Code
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  )
}

export default Login;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#171223',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40
  },
  image: {
    width: 250,
    height: 250,
  }, 
  mainText: {
    color: 'white',
    fontSize: 30,
    fontWeight: 'bold',
    alignSelf: 'flex-start',
    letterSpacing: 2
  },
  secondaryText: {
    color: 'gray',
    fontSize: 10,
    fontWeight: 'bold',
    alignSelf: 'flex-start',
    marginTop: 15,
    letterSpacing: 2,
  },
  formContainer: {
    width: '100%',
    marginTop: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#706098',
    borderRadius: 15,
    marginBottom: 10,
    paddingVertical: 5,
  },
  inputContainerFocused: {
    borderColor: '#0ac7b8',
    borderWidth: 2,
  },
  icon: {
    marginHorizontal: 10,
  },
  inputFocused:{

  },
  input: {
    flex: 1,
    color: 'white',
    fontSize: 15,
    paddingHorizontal: 10,
    paddingVertical: 12,
    letterSpacing: 2,
  },

  loginButton: {
    backgroundColor: '#0ac7b8',
    borderRadius: 25,
    paddingVertical: 15,
    marginTop:15,
    alignItems: 'center',
    marginBottom: 10,
    
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
    letterSpacing:2,
    fontSize: 20,
  },
  forgotPasswordText: {
    color: 'gray',
    fontSize: 14,
    alignSelf: 'flex-end',
    marginBottom: 20,
    
  },
  signUpLink: {
    position: 'static',
    bottom:0,
  },
  signUpText: {
    color: '#0ac7b8',
    fontSize: 16,
    fontWeight: 'bold',
    
  },
  resetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(8, 6, 15, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  resetCard: {
    width: '100%',
    backgroundColor: '#1E1930',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: '#352D52',
    gap: 12,
  },
  resetTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  resetSub: {
    color: '#C8C3DE',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  resetInput: {
    width: '100%',
    height: 48,
    backgroundColor: '#171223',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#3A3256',
    paddingHorizontal: 14,
    color: '#FFFFFF',
    fontSize: 15,
  },
  resetBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  resetCancelBtn: {
    flex: 1,
    backgroundColor: '#2B2442',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  resetCancelText: {
    color: '#EAE6FF',
    fontWeight: 'bold',
    fontSize: 14,
  },
  resetPrimaryBtn: {
    flex: 1,
    backgroundColor: '#0ac7b8',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  resetPrimaryText: {
    color: '#171223',
    fontWeight: 'bold',
    fontSize: 14,
  },
})
