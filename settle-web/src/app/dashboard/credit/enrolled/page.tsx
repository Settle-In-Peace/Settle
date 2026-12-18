'use client';

import { useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';
import { EmailVerificationPrompt } from '@/components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequiredPayload } from '@/lib/emailVerification';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';

/**
 * Return target after the hosted (IdentityIQ) checkout. Two honest paths:
 *
 *  A. Report import (instant) — the member downloads their first report PDF
 *     from the IdentityIQ member portal and imports it here. The workspace
 *     fills immediately and the enrollment flips active on a confirmed
 *     import. No credentials ever change hands.
 *  B. Self-attestation (business-day) — the member confirms they finished
 *     checkout; staff reconcile against the partner conversion report
 *     (subid = enrollment id) and activation completes, usually within one
 *     business day.
 *
 * The earlier credential-verify path was removed 2026-12-12: the IDIQ
 * member portal is bot-shielded (Incapsula), so direct verification could
 * never succeed — and members should never hand passwords to a scrape
 * that cannot work.
 */
export default function EnrolledRedirectPage() {
  const [state, setState] = useState<'idle' | 'busy' | 'confirmed'>('idle');
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);

  async function attest() {
    setState('busy'); setError(''); setVerificationRequired(false);
    try {
      const t = getToken();
      const res = await fetch(`${API}/credit-enrollment/hosted-confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        body: '{}',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        if (isEmailVerificationRequiredPayload(d)) {
          announceEmailVerificationRequired();
          setVerificationRequired(true);
          setState('idle');
          return;
        }
        throw new Error(d.message || `Confirmation failed (${res.status})`);
      }
      setState('confirmed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirmation failed');
      setState('idle');
    }
  }

  return (
    <div className="max-w-lg mx-auto py-16 px-4">
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-8">
        <h1 className="text-xl font-bold text-emerald-800 dark:text-emerald-200 mb-3 text-center">
          Finished enrolling on IdentityIQ?
        </h1>

        <div className="rounded-xl bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-900 p-5 mb-5">
          <h2 className="font-semibold text-emerald-800 dark:text-emerald-200 mb-2">
            Fastest: import your first report now
          </h2>
          <ol className="text-sm text-zinc-600 dark:text-zinc-400 list-decimal list-inside space-y-1.5 mb-4">
            <li>
              Log in to your new member account on the partner site where you completed checkout
            </li>
            <li>Download your credit report PDF</li>
            <li>Import it here — your accounts land in your dispute workspace in about a minute</li>
          </ol>
          <Link
            href="/report-import"
            className="block text-center rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white"
          >
            Import my report
          </Link>
          <p className="text-xs text-zinc-500 mt-2">
            The PDF is read in your browser — the file itself is never uploaded. Importing
            your report also activates your monitoring workspace right away.
          </p>
        </div>

        {state === 'confirmed' ? (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 p-4 text-center mb-4">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Confirmation recorded. We reconcile new memberships against our partner&apos;s
              enrollment report — activation usually completes within one business day.
              You can still import your report now if you don&apos;t want to wait.
            </p>
          </div>
        ) : (
          <div className="mb-4">
            {verificationRequired && <div className="mb-3"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div>}
            {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
            <button
              onClick={attest}
              disabled={state === 'busy'}
              className="w-full rounded-xl border border-zinc-300 px-6 py-2.5 text-sm font-semibold text-zinc-500 disabled:opacity-50"
            >
              {state === 'busy'
                ? 'Recording…'
                : 'I finished checkout — confirm my enrollment manually'}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2 text-center">
          <Link href="/dashboard/credit" className="text-sm text-blue-600 hover:underline">
            Back to Credit Monitoring
          </Link>
          <Link href="/dashboard/credit/enroll" className="text-sm text-zinc-400 hover:underline">
            Haven&apos;t finished yet? Back to enrollment
          </Link>
        </div>
      </div>
    </div>
  );
}
