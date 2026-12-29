'use client';

import { useState } from 'react';
import Link from 'next/link';
import { getAuthenticatedApi } from '@/lib/api';

interface Props {
  /** What triggered the upsell — shown as context line when present. */
  reason?: string;
  compact?: boolean;
}

export function isUpgradeRequiredError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const e = err as Error & { status?: number; data?: { upgradeRequired?: boolean } };
  return e.status === 402 || Boolean(e.data?.upgradeRequired) || err.message.includes('Dispute Pro') || err.message.includes('Settle Pro');
}

/**
 * Dispute Pro upgrade card — two honest paths. Never frame the monitored
 * path as "free": the consumer pays for the monitoring membership (billed
 * by the provider). Pro is included at no EXTRA charge on that path, and
 * the FTC 255 commission disclosure must stay inline next to the link.
 */
export default function DisputeProUpsell({ reason, compact }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function checkout() {
    setBusy(true);
    setError('');
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ url: string }>('/dispute-pro/checkout', { method: 'POST', body: JSON.stringify({}) });
      if (res.url) window.location.href = res.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout unavailable right now');
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900 dark:bg-blue-950/40">
      <p className="text-sm font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">Settle Pro — two ways in</p>
      {reason ? <p className="mt-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">{reason}</p> : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-emerald-300 bg-white p-4 dark:border-emerald-800 dark:bg-zinc-900">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Included with monitoring — most users choose this</p>
          <p className="mt-2 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
            Enroll in 3-bureau credit monitoring through our partner and Pro is{' '}
            <strong>included at no extra charge</strong> — plus monthly refreshed reports, so the software can
            track what your disputes actually changed and plan the next round automatically.
          </p>
          <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            The membership is a separate subscription billed by the provider.{' '}
            <strong>We earn a commission from the provider when you enroll through our link</strong> — that
            commission is why we can include Pro at no extra charge.
          </p>
          <Link
            href="/dashboard/credit/enroll"
            className="mt-3 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Enroll in monitoring →
          </Link>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Or subscribe direct — bring your own reports</p>
          <p className="mt-2 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
            <strong>$19.99/mo founding rate — locked forever</strong> for as long as you stay subscribed
            (the standard rate becomes $24.99/mo when the founding window closes). Use free reports from
            annualcreditreport.com — you re-import them yourself to track results. Same Pro features,
            no monitoring membership.
          </p>
          <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            Import all three bureaus — Equifax, Experian, and TransUnion each hold different tradelines,
            so the full picture only exists when all three are in.
          </p>
          <button
            onClick={checkout}
            disabled={busy}
            className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {busy ? 'Opening secure checkout…' : 'Subscribe — $19.99/mo founding rate'}
          </button>
          {error ? <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p> : null}
        </div>
      </div>

      {!compact ? (
        <ul className="mt-4 list-disc pl-5 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
          <li>Pro includes: round 2+ escalation and method-of-verification letters, unlimited creditor-letter analysis, ongoing campaign tracking, the SI coach chat that knows your credit file and deadlines, SMS deadline reminders, and personalized lender matching — which lenders pull your strongest bureau file in your state.</li>
          <li>Round 1 self-print dispute letters stay free on every plan — always.</li>
          <li>Flat pricing. No fee is ever contingent on bureau outcomes or deletions. Cancel anytime.</li>
        </ul>
      ) : null}
    </div>
  );
}
