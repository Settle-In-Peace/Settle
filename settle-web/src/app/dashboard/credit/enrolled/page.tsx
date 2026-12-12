'use client';

import { useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';

/**
 * Return target after the hosted (IdentityIQ) checkout. Active verification:
 * the member enters the portal credentials they just created at checkout —
 * a successful member-portal login is proof of an active membership, so the
 * pull verifies, activates monitoring, and lands the first report in one
 * step. Credentials are used once in memory and never stored. The passive
 * self-attestation path remains as a fallback for members whose portal
 * access isn't live yet.
 */
export default function EnrolledRedirectPage() {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function verify() {
    setState('busy'); setError('');
    try {
      const t = getToken();
      const res = await fetch(`${API}/credit-enrollment/hosted-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        body: JSON.stringify({ username: username.trim(), password, consent }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          (Array.isArray(data.message) ? data.message.join(' ') : data.message) ||
            `Verification failed (${res.status})`,
        );
      }
      setState('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed');
      setState('error');
    }
  }

  async function attest() {
    setState('busy'); setError('');
    try {
      const t = getToken();
      const res = await fetch(`${API}/credit-enrollment/hosted-confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        body: '{}',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || `Confirmation failed (${res.status})`);
      }
      setError('');
      setState('idle');
      alert(
        'Confirmation recorded — your enrollment will be verified against our partner report, usually within one business day.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirmation failed');
      setState('error');
    }
  }

  const inputCls =
    'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-black dark:text-white placeholder-zinc-400';

  return (
    <div className="max-w-lg mx-auto py-16 px-4">
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-8">
        {state === 'done' ? (
          <div className="text-center">
            <h1 className="text-xl font-bold text-emerald-800 dark:text-emerald-200 mb-3">
              Membership verified — monitoring is active
            </h1>
            <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-6">
              Your first 3-bureau report is already parsed into your workspace — no
              downloads, no file handling. Alerts and score tracking begin with the
              next scheduled pull.
            </p>
            <div className="flex flex-col gap-3">
              <Link
                href="/dashboard/credit"
                className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white inline-block"
              >
                View your credit monitoring
              </Link>
              <Link
                href="/debts"
                className="rounded-xl border border-zinc-300 px-6 py-3 font-semibold text-zinc-600 inline-block"
              >
                Review imported accounts
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-bold text-emerald-800 dark:text-emerald-200 mb-3 text-center">
              Finished enrolling on IdentityIQ?
            </h1>
            <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-5">
              Enter the member username and password you just created at checkout.
              We use them <strong>once</strong> to verify your membership and pull your
              first 3-bureau report straight into your workspace — they are never
              stored, and monitoring activates immediately instead of within a
              business day.
            </p>
            {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
            <div className="flex flex-col gap-3 mb-4">
              <input
                className={inputCls}
                placeholder="IdentityIQ member username or email"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="off"
              />
              <div className="relative">
                <input
                  className={`${inputCls} pr-10`}
                  type={showPassword ? 'text' : 'password'}
                  placeholder="IdentityIQ member password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 text-xs"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <label className="flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 shrink-0"
                />
                <span>
                  I authorize Settle In Peace to use these credentials once, in memory, to log
                  into my IdentityIQ member account, verify my membership, and pull my credit
                  report. I understand they are never stored or saved.
                </span>
              </label>
            </div>
            <div className="flex flex-col gap-3">
              <button
                onClick={verify}
                disabled={state === 'busy' || !consent || !username.trim() || !password}
                className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white disabled:opacity-50"
              >
                {state === 'busy' ? 'Verifying & pulling your report…' : 'Verify membership & pull my report'}
              </button>
              <button
                onClick={attest}
                disabled={state === 'busy'}
                className="rounded-xl border border-zinc-300 px-6 py-2.5 text-sm font-semibold text-zinc-500 disabled:opacity-50"
              >
                Can&apos;t log in yet? Confirm manually instead
              </button>
              <Link
                href="/dashboard/credit/enroll"
                className="text-center text-sm text-blue-600 hover:underline"
              >
                Not yet — back to enrollment
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
