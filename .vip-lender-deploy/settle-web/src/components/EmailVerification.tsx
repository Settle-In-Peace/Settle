'use client';

import { FormEvent, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getAuthenticatedApi } from '../lib/api';
import { clearAuth, getStoredUser, isAuthenticated, storeAuth } from '../lib/authUtils';
import { EMAIL_VERIFICATION_EVENT, EMAIL_VERIFIED_EVENT } from '../lib/emailVerification';

type Profile = {
  email?: string;
  emailVerified?: boolean;
};

function useEmailVerificationFlow() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);

  const verify = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!email || code.length !== 6 || loading) return;
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await getAuthenticatedApi()<{
        success: boolean;
        accessToken?: string;
        refreshToken?: string;
        user?: any;
      }>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email, code }),
      });
      if (response.success && response.accessToken && response.user) {
        storeAuth(response.accessToken, response.user, response.refreshToken);
        setVerified(true);
        setMessage('Email verified — you can continue.');
        window.dispatchEvent(new CustomEvent(EMAIL_VERIFIED_EVENT));
      } else {
        setError('Invalid or expired code.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired code.');
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (!email || resending) return;
    setResending(true);
    setError('');
    setMessage('');
    try {
      await getAuthenticatedApi()('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage('A fresh code is on its way.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend the code yet.');
    } finally {
      setResending(false);
    }
  };

  return { email, setEmail, code, setCode, loading, resending, message, error, verified, setVerified, verify, resend, setMessage, setError };
}

function VerificationForm({ flow, compact = false }: { flow: ReturnType<typeof useEmailVerificationFlow>; compact?: boolean }) {
  return (
    <form onSubmit={flow.verify} className={compact ? 'space-y-2' : 'mt-3 space-y-2'}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          aria-label="Email verification code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          value={flow.code}
          onChange={(e) => flow.setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="6-digit code"
          className="min-w-0 flex-1 rounded-lg border border-blue-300 bg-white px-3 py-2 text-center text-lg font-bold tracking-[0.25em] text-zinc-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-blue-800 dark:bg-zinc-950 dark:text-white dark:focus:ring-blue-950"
        />
        <button
          type="submit"
          disabled={flow.loading || flow.code.length !== 6}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {flow.loading ? 'Verifying…' : 'Verify'}
        </button>
        <button
          type="button"
          onClick={flow.resend}
          disabled={flow.resending}
          className="rounded-lg border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950"
        >
          {flow.resending ? 'Sending…' : 'Resend'}
        </button>
      </div>
      {flow.error ? <p className="text-xs font-medium text-red-600 dark:text-red-400">{flow.error}</p> : null}
      {flow.message ? <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{flow.message}</p> : null}
    </form>
  );
}

/**
 * Inline recovery panel shown at the exact sensitive action that returned
 * EMAIL_VERIFICATION_REQUIRED. It deliberately does not log the user out or
 * navigate away — the interrupted form/page stays in place for retry.
 */
export function EmailVerificationPrompt({ email: initialEmail, onVerified }: { email?: string; onVerified?: () => void }) {
  const flow = useEmailVerificationFlow();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const stored = getStoredUser();
    flow.setEmail(initialEmail || stored?.email || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEmail]);

  useEffect(() => {
    if (flow.verified) onVerified?.();
  }, [flow.verified, onVerified]);

  if (dismissed || flow.verified) {
    return flow.verified ? (
      <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
        Email verified — retry the action you were taking.
      </div>
    ) : null;
  }

  return (
    <div className="rounded-xl border border-blue-300 bg-blue-50 p-4 shadow-sm dark:border-blue-900 dark:bg-blue-950/70">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-blue-950 dark:text-blue-100">Verify your email to continue</h3>
          <p className="mt-1 text-xs leading-relaxed text-blue-800 dark:text-blue-200">
            This action touches credit, legal, identity, or mailing data. Enter the code we sent to {flow.email || 'your email'} — your work on this page is still here.
          </p>
        </div>
        <button
          type="button"
          aria-label="Dismiss email verification prompt"
          onClick={() => setDismissed(true)}
          className="rounded-md px-2 py-1 text-blue-700 hover:bg-blue-100 dark:text-blue-300 dark:hover:bg-blue-900"
        >
          ×
        </button>
      </div>
      <VerificationForm flow={flow} compact />
    </div>
  );
}

const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

/**
 * Persistent, non-blocking verification nudge for authenticated members. It
 * floats below the workspace instead of gating it and expands automatically
 * when a sensitive endpoint reports EMAIL_VERIFICATION_REQUIRED.
 */
export default function EmailVerificationBanner() {
  const pathname = usePathname() || '';
  const flow = useEmailVerificationFlow();
  const [mounted, setMounted] = useState(false);
  const [checking, setChecking] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [dismissedForSession, setDismissedForSession] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const open = () => {
      setExpanded(true);
      setDismissedForSession(false);
    };
    window.addEventListener(EMAIL_VERIFICATION_EVENT, open);
    return () => window.removeEventListener(EMAIL_VERIFICATION_EVENT, open);
  }, []);

  useEffect(() => {
    if (!mounted || !isAuthenticated() || AUTH_ROUTES.some((route) => pathname.startsWith(route))) {
      setChecking(false);
      return;
    }
    const stored = getStoredUser() as Profile | null;
    if (stored?.email) flow.setEmail(stored.email);
    if (stored?.emailVerified === true) {
      flow.setVerified(true);
      setChecking(false);
      return;
    }
    let cancelled = false;
    getAuthenticatedApi()<Profile>('/auth/profile', { method: 'GET' })
      .then((profile) => {
        if (cancelled) return;
        if (profile?.email) flow.setEmail(profile.email);
        if (profile?.emailVerified === true) flow.setVerified(true);
      })
      .catch(() => {
        // The banner is advisory; auth failures are handled by the page-level client.
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, pathname]);

  if (!mounted || checking || flow.verified || !isAuthenticated()) return null;
  if (AUTH_ROUTES.some((route) => pathname.startsWith(route))) return null;
  if (dismissedForSession && !expanded) return null;

  return (
    <aside
      aria-label="Email verification reminder"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl rounded-2xl border border-blue-300 bg-white/95 p-4 shadow-2xl shadow-blue-950/20 backdrop-blur dark:border-blue-800 dark:bg-zinc-950/95 sm:left-auto sm:right-4 sm:w-[32rem]"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 8l7.9 5.3a2 2 0 002.2 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-zinc-950 dark:text-white">Verify your email — we sent a code</h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                You can use your dashboard now. Verification is needed before credit reports, dispute letters, monitoring, Sprint Mail, or phone verification.
              </p>
            </div>
            <button
              type="button"
              aria-label={expanded ? 'Collapse email verification' : 'Dismiss email verification'}
              onClick={() => expanded ? setExpanded(false) : setDismissedForSession(true)}
              className="rounded-md px-2 py-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
            >
              {expanded ? '−' : '×'}
            </button>
          </div>
          {expanded ? (
            <VerificationForm flow={flow} />
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Enter code
              </button>
              <button
                type="button"
                onClick={flow.resend}
                disabled={flow.resending}
                className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {flow.resending ? 'Sending…' : 'Resend code'}
              </button>
              {flow.message ? <span className="self-center text-xs font-medium text-emerald-700 dark:text-emerald-300">{flow.message}</span> : null}
              {flow.error ? <span className="self-center text-xs font-medium text-red-600 dark:text-red-400">{flow.error}</span> : null}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
