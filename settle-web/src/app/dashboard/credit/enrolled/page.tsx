'use client';

import { useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';

/**
 * Return target after the hosted (IdentityIQ) checkout. The applicant
 * self-attests here; activation happens after reconciliation against the
 * partner-portal conversion report — never on attestation alone.
 */
export default function EnrolledRedirectPage() {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');

  async function confirm() {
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
      setState('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirmation failed');
      setState('error');
    }
  }

  return (
    <div className="max-w-lg mx-auto py-16 px-4 text-center">
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-8">
        {state === 'done' ? (
          <>
            <h1 className="text-xl font-bold text-emerald-800 dark:text-emerald-200 mb-3">
              Enrollment confirmation received
            </h1>
            <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-4">
              We're verifying your enrollment against our partner report — this usually
              completes within one business day. You don't need to do anything else.
            </p>
            <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-6">
              Meanwhile: log into your IdentityIQ member portal, download your first
              3-bureau credit report PDF, and import it here — that feeds your
              dispute engine immediately.
            </p>
            <div className="flex flex-col gap-3">
              <Link
                href="/report-import"
                className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white inline-block"
              >
                Import your credit report
              </Link>
              <Link
                href="/dashboard/credit"
                className="rounded-xl border border-zinc-300 px-6 py-3 font-semibold text-zinc-600 inline-block"
              >
                Back to Credit Monitoring
              </Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold text-emerald-800 dark:text-emerald-200 mb-3">
              Finished enrolling on IdentityIQ?
            </h1>
            <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-6">
              If you completed checkout on our partner's secure page, confirm below and
              we'll verify your membership. If you haven't finished yet, go back and
              complete enrollment first — checking out is what activates your monitoring.
            </p>
            {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
            <div className="flex flex-col gap-3">
              <button
                onClick={confirm}
                disabled={state === 'busy'}
                className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white disabled:opacity-50"
              >
                {state === 'busy' ? 'Confirming…' : 'Yes — I completed enrollment'}
              </button>
              <Link
                href="/dashboard/credit/enroll"
                className="rounded-xl border border-zinc-300 px-6 py-3 font-semibold text-zinc-600 inline-block"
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
