import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Pressable, Linking } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../navigation/AppNavigator';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { register, verifyEmailOtp, resendEmailOtp, User } from '../services/auth';
import { enrollPasskey, isPasskeySupported } from '../services/passkey';
import { colors } from '../theme/colors';

type RegisterScreenProps = NativeStackScreenProps<AuthStackParamList, 'Register'> & {
  setUser: (user: User | null) => void;
};

// Mirrors the web registration rule: international numbers need a leading
// plus; US/Canada local and national formats are accepted and normalized by
// the API to E.164.
function isValidPhoneInput(value: string): boolean {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) return /^[1-9]\d{7,14}$/.test(digits);
  return /^1\d{10}$/.test(digits) || /^[2-9]\d{9}$/.test(digits);
}

const TOS_CONSENT_VERSION = 'register-v1';

export default function RegisterScreen({ navigation, setUser }: RegisterScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // Register returns requiresVerification — no tokens until the emailed
  // code is confirmed. pendingPasskey remembers whether to enroll a
  // passkey right after verification succeeds.
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [code, setCode] = useState('');
  const [pendingPasskey, setPendingPasskey] = useState(false);
  const [notice, setNotice] = useState('');
  const [tosConsent, setTosConsent] = useState(false);
  // Resend cooldown — each tap fires a real email, so pace it.
  const RESEND_COOLDOWN_S = 45;
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function handleRegister(wantPasskey: boolean) {
    setError('');
    if (!isValidPhoneInput(phone)) {
      setError('Enter a valid phone number with country code (for example +1 555 123 4567).');
      return;
    }
    if (!tosConsent) {
      setError('Please agree to the Terms of Service and Privacy Policy to continue.');
      return;
    }
    setLoading(true);
    try {
      const response = await register({ email, password, name, phone, tosAccepted: tosConsent, tosConsentVersion: TOS_CONSENT_VERSION });
      if (response.success) {
        setPendingPasskey(wantPasskey);
        setAwaitingCode(true);
        setResendIn(RESEND_COOLDOWN_S); // a code was already sent by register
        setNotice(`We sent a verification code to ${email}.`);
      } else {
        setError(response.error || 'Registration failed');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Could not create account');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify() {
    setError('');
    setLoading(true);
    try {
      const response = await verifyEmailOtp(email, code.trim());
      if (response.success && response.user) {
        if (pendingPasskey) {
          try {
            await enrollPasskey();
          } catch {
            // Non-fatal — the account is verified; a passkey can be
            // added later from sign-in. Surface nothing blocking.
            setNotice('Signed in — passkey setup was skipped.');
          }
        }
        setUser(response.user);
      } else {
        setError(response.error || 'Verification failed');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Invalid verification code');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (resendIn > 0) return;
    try {
      await resendEmailOtp(email);
      setNotice('Code resent — check your email.');
      setError('');
      setResendIn(RESEND_COOLDOWN_S);
    } catch {
      setError('Could not resend the code yet — try again in a moment.');
    }
  }

  if (awaitingCode) {
    return (
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>Check your email</Text>
            <Text style={styles.subtitle}>Enter the 6-digit code we sent to {email}</Text>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <Input
              label="Verification code"
              placeholder="123456"
              value={code}
              onChangeText={setCode}
              keyboardType="numeric"
            />

            <Button
              title={loading ? 'Verifying...' : pendingPasskey ? 'Verify & Create Passkey' : 'Verify & Sign In'}
              onPress={handleVerify}
              disabled={loading || code.trim().length < 6}
            />

            <View style={styles.footer}>
              <Text style={styles.footerText}>Didn&apos;t get it?</Text>
              <Text
                style={[styles.link, resendIn > 0 && styles.linkDisabled]}
                onPress={resendIn > 0 ? undefined : handleResend}
              >
                {resendIn > 0 ? `Resend code (${resendIn}s)` : 'Resend code'}
              </Text>
            </View>
            <View style={styles.footer}>
              <Text style={styles.link} onPress={() => { setAwaitingCode(false); setCode(''); }}>
                Back
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Create account</Text>
        <Text style={styles.subtitle}>Start settling your debts with confidence</Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <Input label="Full name" placeholder="Jane Doe" value={name} onChangeText={setName} />
        <Input label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" />
        <Input label="Phone (required)" placeholder="+1 555 123 4567" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Input label="Password" placeholder="8+ chars, upper, lower, number, symbol" value={password} onChangeText={setPassword} secureTextEntry />

        <View style={styles.consentRow}>
          <Pressable
            onPress={() => setTosConsent((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: tosConsent }}
            hitSlop={8}
          >
            <View style={[styles.checkbox, tosConsent && styles.checkboxOn]}>
              {tosConsent ? <Text style={styles.checkboxMark}>✓</Text> : null}
            </View>
          </Pressable>
          <Text style={styles.consentText}>
            I agree to the{' '}
            <Text style={styles.consentLink} onPress={() => Linking.openURL('https://settleinpeace.com/terms')}>Terms of Service</Text>
            {' '}and{' '}
            <Text style={styles.consentLink} onPress={() => Linking.openURL('https://settleinpeace.com/privacy-app')}>Privacy Policy</Text>
            .
          </Text>
        </View>

        <Button title={loading ? 'Creating...' : 'Create Account'} onPress={() => handleRegister(false)} disabled={loading || !email || !password || !name || !phone.trim()} />

        {isPasskeySupported() && (
          <>
            <View style={styles.dividerRow}>
              <View style={styles.divider} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.divider} />
            </View>
            <Button
              title="Create Account with Passkey"
              onPress={() => handleRegister(true)}
              disabled={loading || !email || !password || !name || !phone.trim()}
            />
            <Text style={styles.passkeyHint}>
              After email verification, Face ID sets up a passkey so you can sign in without a password.
            </Text>
          </>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account?</Text>
          <Text style={styles.link} onPress={() => navigation.navigate('Login')}>
            Sign in
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 24,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: colors.textMuted,
    marginBottom: 24,
  },
  error: {
    color: colors.danger,
    marginBottom: 12,
    fontSize: 14,
  },
  notice: {
    color: colors.primary,
    marginBottom: 12,
    fontSize: 14,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
    gap: 10,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  passkeyHint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 16,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
    backgroundColor: colors.card,
  },
  checkboxOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkboxMark: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  consentText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  consentLink: {
    color: colors.primary,
    fontWeight: '700',
  },
  footer: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
  },
  footerText: {
    color: colors.textMuted,
  },
  link: {
    color: colors.primary,
    fontWeight: '700',
  },
  linkDisabled: {
    opacity: 0.5,
  },
});
