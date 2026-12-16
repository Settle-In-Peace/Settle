'use client';

import Link from 'next/link';

/**
 * First-run path chooser — the honest two-door presentation. Never frame
 * the monitored path as free: the membership is billed by the provider and
 * costs more than the direct Pro subscription. What it genuinely adds is
 * automation (monthly refreshed reports power result tracking) and the
 * included Pro subscription. FTC 255: commission disclosure stays inline.
 */
export default function OnboardingPaths() {
  return (
    <section className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-lg font-semibold text-black dark:text-white">Choose how you want to work — you can switch later</h2>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border-2 border-emerald-300 p-5 dark:border-emerald-800">
          <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Monitored path — everything automated</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
            <li>3-bureau credit monitoring through our partner MyFreeScoreNow — <strong>$1 trial, then $29.90/mo, billed by them</strong></li>
            <li><strong>Dispute Pro included at no extra charge</strong> — round 2+ escalation letters, unlimited letter analysis</li>
            <li>Fresh reports monthly — the software tracks what your disputes actually changed and plans the next round</li>
            <li>Score tracking, new-account and inquiry alerts while your disputes run</li>
          </ul>
          <p className="mt-3 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            We earn a commission from the provider when you enroll through our link — that commission is why
            Pro comes included. The membership is a separate subscription you can cancel with the provider anytime.
          </p>
          <Link
            href="/dashboard/credit/enroll"
            className="mt-4 inline-block rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
          >
            Enroll in monitoring — $1 trial →
          </Link>
        </div>

        <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-700">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">DIY path — free reports, you drive</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
            <li>Free weekly reports from annualcreditreport.com — the only official source</li>
            <li><strong>Round-1 dispute tools free forever</strong> — import, analysis, recommendations, letter generation, self-print</li>
            <li>You re-import reports yourself to track what changed</li>
            <li>Optional Settle Pro at $19.99/mo flat — escalation rounds, letter analysis, the SI coach, lender matching, and SMS deadline reminders</li>
          </ul>
          <p className="mt-3 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            No subscription required to start. No fee is ever contingent on bureau outcomes or deletions.
          </p>
          <Link
            href="/report-import"
            className="mt-4 inline-block rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-semibold text-zinc-800 hover:border-zinc-400 dark:border-zinc-600 dark:text-zinc-200 dark:hover:border-zinc-500"
          >
            Import a free report →
          </Link>
        </div>
      </div>
    </section>
  );
}
