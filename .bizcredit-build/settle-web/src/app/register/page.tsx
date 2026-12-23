'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { startRegistration } from '@simplewebauthn/browser';
import { createJsonApiClient } from '@settle/shared-sdk/auth';
import { storeAuth, isValidEmail, clearAuth } from '../../lib/authUtils';
import { attachStoredPartnerCode, getStoredPartnerCode } from '../../lib/partnerReferral';
import { trackSignUp } from '../../lib/ads';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorMessage from '../../components/ErrorMessage';
import Logo from '../../components/Logo';
import PasswordInput from '../../components/PasswordInput';

import { API_URL } from '@/lib/apiUrl';

/**
 * ?next= post-signup redirect — internal paths only. Rejects absolute URLs,
 * protocol-relative (//host), whitespace, and backslash tricks so the param
 * can't become an open redirect.
 */
const safeNextPath = (v: string | null): string | null =>
  v && v.startsWith('/') && !v.startsWith('//') && !/[\s\\]/.test(v) ? v : null;

// Accept international numbers with a leading plus, plus US/Canada local or
// national formats. The API normalizes these to E.164 before storing/sending.

// Versioned ToS clickwrap language — bump when the consent sentence changes so
// consent-log rows stay attributable to the wording the user saw.
const TOS_CONSENT_VERSION = 'register-v1';
const REF_CODE_KEY = 'sip_consumer_referral_code';
const REF_CLICK_KEY = 'sip_consumer_referral_click_id';
const cleanReferralCode = (value: string | null): string =>
  (value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
const isValidPhoneInput = (value: string): boolean => {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) return /^[1-9]\d{7,14}$/.test(digits);
  return /^1\d{10}$/.test(digits) || /^[2-9]\d{9}$/.test(digits);
};

export default function RegisterPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <RegisterContent />
    </Suspense>
  );
}

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));
  const postSignupPath = next ?? '/dashboard';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState('');
  const [tosConsent, setTosConsent] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [referralClickId, setReferralClickId] = useState('');

  useEffect(() => {
    const urlCode = cleanReferralCode(searchParams.get('ref'));
    const storedCode = cleanReferralCode(localStorage.getItem(REF_CODE_KEY));
    const code = urlCode || storedCode;
    if (code) {
      setReferralCode(code);
      localStorage.setItem(REF_CODE_KEY, code);
    }
    const clickId = localStorage.getItem(REF_CLICK_KEY);
    if (clickId) setReferralClickId(clickId);
  }, [searchParams]);

  const apiCall = createJsonApiClient({
    getBaseUrl: () => API_URL,
    getToken: () => null,
    timeout: 0,
    onUnauthorized: () => {
      clearAuth();
      router.push('/login');
    },
  });

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!isValidEmail(email)) {
      setError('Please enter a valid email');
      return;
    }

    if (phone.trim() && !isValidPhoneInput(phone)) {
      setError('Please enter a valid phone number. Use your country code (for example +1 555 123 4567).');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
    if (!passwordRegex.test(password)) {
      setError('Password must contain uppercase, lowercase, number, and special character');
      return;
    }

    if (!tosConsent) {
      setError('Please agree to the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setLoading(true);

    try {
      const response = await apiCall<{
        success: boolean;
        accessToken?: string;
        refreshToken?: string;
        user?: any;
        requiresVerification?: boolean;
        email?: string;
        devCode?: string;
        message?: string;
        error?: string;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, firstName, lastName, phone: phone.trim(), tosAccepted: tosConsent, tosConsentVersion: TOS_CONSENT_VERSION, referralCode: referralCode || undefined, referralClickId: referralClickId || undefined, partnerReferralCode: getStoredPartnerCode() || undefined }),
      });

      if (response.success && response.accessToken) {
        storeAuth(response.accessToken, response.user, response.refreshToken);
        trackSignUp('password');
        setInfo('Account created! You can now add a passkey for faster login.');
        await attachStoredPartnerCode();
        router.push(postSignupPath);
      } else if (response.success && response.requiresVerification && response.email) {
        const query = new URLSearchParams({ mode: 'otp', email: response.email, sent: '1', registered: '1' });
        if (response.devCode) query.set('devCode', response.devCode);
        if (next) query.set('next', next);
        router.push(`/login?${query.toString()}`);
      } else {
        setError(response.error || 'Registration failed');
      }
    } catch (err) {
      if (err instanceof Error && (err as any).name === 'AbortError') {
        setError('Request was cancelled. This is often caused by a browser extension. Try disabling extensions or use an incognito window.');
      } else {
        setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Register with passkey (passwordless) — creates account and immediately registers a passkey
  const handlePasskeyRegister = async () => {
    setError('');
    setInfo('');

    if (!isValidEmail(email)) {
      setError('Please enter a valid email');
      return;
    }

    if (phone.trim() && !isValidPhoneInput(phone)) {
      setError('Please enter a valid phone number. Use your country code (for example +1 555 123 4567).');
      return;
    }

    if (!tosConsent) {
      setError('Please agree to the Terms of Service and Privacy Policy to continue.');
      return;
    }

    setLoading(true);

    try {
      // Step 1: Create account with a random password (passkey-only account)
      const tempPassword = `${crypto.randomUUID()}!A1a`;
      const regRes = await apiCall<{
        success: boolean;
        accessToken?: string;
        refreshToken?: string;
        user?: any;
        requiresVerification?: boolean;
        email?: string;
        devCode?: string;
        message?: string;
        error?: string;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password: tempPassword, firstName, lastName, phone: phone.trim(), tosAccepted: tosConsent, tosConsentVersion: TOS_CONSENT_VERSION, referralCode: referralCode || undefined, referralClickId: referralClickId || undefined, partnerReferralCode: getStoredPartnerCode() || undefined }),
      });

      if (!regRes.success) {
        setError(regRes.error || 'Registration failed');
        return;
      }

      if (!regRes.accessToken && regRes.requiresVerification && regRes.email) {
        const query = new URLSearchParams({ mode: 'otp', email: regRes.email, sent: '1', registered: '1' });
        if (regRes.devCode) query.set('devCode', regRes.devCode);
        if (next) query.set('next', next);
        router.push(`/login?${query.toString()}`);
        return;
      }

      if (!regRes.accessToken) {
        setError('Registration failed');
        return;
      }

      storeAuth(regRes.accessToken, regRes.user, regRes.refreshToken);
      trackSignUp('passkey');
      await attachStoredPartnerCode();

      // Step 2: Get passkey registration options
      const optionsRes = await fetch(`${API_URL}/auth/passkey/register/options`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${regRes.accessToken}`,
        },
      });
      const options = await optionsRes.json();

      // Step 3: Start browser passkey registration (Touch ID, Face ID, etc.)
      const credential = await startRegistration({ optionsJSON: options });

      // Step 4: Verify with server
      const verifyRes = await fetch(`${API_URL}/auth/passkey/register/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${regRes.accessToken}`,
        },
        body: JSON.stringify({ credential, challenge: options.challenge }),
      });
      const result = await verifyRes.json();

      if (result.verified) {
        setInfo('Passkey registered! Redirecting...');
        router.push(postSignupPath);
      } else {
        setInfo('Account created, but passkey setup failed. You can add it later in settings.');
        router.push(postSignupPath);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'NotAllowedError') {
        setError('Passkey registration was cancelled');
      } else {
        setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-zinc-50 dark:bg-black px-4">
      <div className="w-full max-w-md p-8 bg-white dark:bg-zinc-900 rounded-2xl shadow-lg">

        {/* Header */}
        <div className="text-center mb-6">
          <Link href="/" className="inline-block text-xl mb-2">
            <Logo variant="blue" />
          </Link>
          <h1 className="text-2xl font-bold text-black dark:text-white">Create your account</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">Free assessment, no obligation, no credit check</p>
        </div>

        {error && <ErrorMessage message={error} />}
        {info && (
          <div className="mb-4 p-3 bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg text-sm text-green-700 dark:text-green-300">
            {info}
          </div>
        )}

        {/* Form fields (shared by both password and passkey registration) */}
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">First Name</label>
              <input
                type="text"
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">Last Name</label>
              <input
                type="text"
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">Email</label>
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Phone Number <span className="text-zinc-400 font-normal">(optional)</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 555 123 4567"
              autoComplete="tel"
              inputMode="tel"
              className="w-full px-3 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800 dark:text-white"
            />
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Optional — you can also add it later in Settings. By entering your number you consent to receive account-related texts from Settle In Peace, including verification codes and progress alerts (msg &amp; data rates may apply; reply STOP to opt out).
            </p>
          </div>

          <div>
            <label className="block mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">Password</label>
            <PasswordInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className="w-full px-3 py-2.5 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-zinc-800 dark:text-white"
            />
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              8+ characters with upper &amp; lowercase letters, a number, and a special character.
            </p>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={tosConsent}
              onChange={(e) => setTosConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              I agree to the{' '}
              <a href="/terms" target="_blank" className="text-blue-600 hover:underline">Terms of Service</a>
              {' '}and{' '}
              <a href="/privacy" target="_blank" className="text-blue-600 hover:underline">Privacy Policy</a>
              .
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 font-medium"
          >
            Create Account
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-700" />
          <span className="text-xs text-zinc-400 font-medium">OR</span>
          <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-700" />
        </div>

        {/* Passkey registration button */}
        <button
          onClick={handlePasskeyRegister}
          disabled={loading}
          className="w-full py-2.5 px-4 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-black rounded-lg hover:bg-zinc-800 dark:hover:bg-zinc-200 focus:outline-none focus:ring-2 focus:ring-zinc-500 disabled:opacity-50 font-medium flex items-center justify-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 7a4 4 0 11-8 0 4 4 0 018 0zM12 11v8m-2-4h4m-6-4h8a2 2 0 012 2v6a2 2 0 01-2 2H8a2 2 0 01-2-2v-6a2 2 0 012-2z" />
          </svg>
          Sign Up with Passkey
        </button>
        <p className="text-xs text-zinc-400 text-center mt-2">
          Passwordless — use Touch ID, Face ID, or a security key
        </p>

        {/* Footer */}
        <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
          Already have an account?{' '}
          <Link href="/login" className="text-blue-600 hover:underline font-medium">Login</Link>
        </p>
      </div>
    </div>
  );
}
