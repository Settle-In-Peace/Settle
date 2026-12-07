'use client';

import { useState } from 'react';
import Link from 'next/link';
import { API_URL } from '@/lib/apiUrl';

const chapters = [
  ['1', 'The Avalanche', 'Pay it yourself in the smart order — the cheapest exit that exists if the math fits.'],
  ['2', 'Balance Transfers', '0% APR for 12–21 months — powerful, with one ugly trap at the end.'],
  ['3', 'Consolidation Loans', 'One payment, lower rate — and the #1 failure mode nobody mentions.'],
  ['4', 'Nonprofit DMPs', 'Credit counseling that cuts interest to 6–10% — often confused with settlement, completely different.'],
  ['5', 'Debt Settlement', 'Negotiate the principal down 40–60% — the highest-value option and the industry with the most scams.'],
  ['6', 'Bankruptcy', 'The legal reset — deepest credit impact, but a hard floor you can actually rebuild from.'],
  ['7', 'Doing Nothing', 'The default — and the most expensive option on the list.'],
];

export default function DebtPlaybookClient() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || state === 'sending') return;
    setState('sending');
    try {
      const res = await fetch(`${API_URL}/nurture/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, source: 'debt-playbook' }),
      });
      setState(res.ok ? 'done' : 'error');
    } catch {
      setState('error');
    }
  }

  return (
    <section className="py-12 px-4">
      <div className="max-w-5xl mx-auto grid lg:grid-cols-2 gap-10">
        <div>
          <h2 className="text-2xl font-black text-black dark:text-white mb-2">
            What&apos;s inside
          </h2>
          <p className="text-zinc-600 dark:text-zinc-400 mb-6">
            7 chapters, ~10 minutes each. No jargon, no sales pitch — just the
            real bill for every door out of debt.
          </p>
          <div className="space-y-3">
            {chapters.map(([n, title, desc]) => (
              <div
                key={n}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 bg-zinc-50 dark:bg-zinc-900/50"
              >
                <div className="flex items-start gap-3">
                  <span className="text-blue-600 font-black text-lg">{n}</span>
                  <div>
                    <p className="font-bold text-black dark:text-white">{title}</p>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">{desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 p-4">
            <p className="font-bold text-blue-900 dark:text-blue-100 mb-1">
              + The decision grid &amp; trap checklist
            </p>
            <p className="text-sm text-blue-800 dark:text-blue-200">
              Match your situation to the right door — and the 5 phrases that
              mean hang up immediately.
            </p>
          </div>
        </div>

        <div className="lg:pl-6">
          <div className="sticky top-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 bg-white dark:bg-zinc-950 shadow-sm">
            {state === 'done' ? (
              <div className="text-center">
                <h2 className="text-2xl font-black text-black dark:text-white mb-3">
                  It&apos;s on the way to your inbox
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 mb-6">
                  Check <strong>{email}</strong> — your Playbook link is in the
                  email we just sent. Or grab it directly:
                </p>
                <a
                  href="/debt-relief-playbook.pdf"
                  className="inline-block w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl transition"
                >
                  Download the Playbook (PDF)
                </a>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-6">
                  Ready for your numbers?{' '}
                  <Link href="/debt-snapshot" className="text-blue-600 font-semibold hover:underline">
                    Run a free debt snapshot
                  </Link>{' '}
                  or{' '}
                  <Link href="/assessment" className="text-blue-600 font-semibold hover:underline">
                    take the 4-minute assessment
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <>
                <h2 className="text-2xl font-black text-black dark:text-white mb-3">
                  Get the free Playbook
                </h2>
                <p className="text-zinc-600 dark:text-zinc-400 mb-6">
                  Enter your email and we&apos;ll send it over instantly — plus a
                  free 7-day course on the laws, traps, and scripts that protect
                  people in debt. Unsubscribe anytime.
                </p>
                <form onSubmit={submit} className="space-y-4">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-3 text-black dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={state === 'sending'}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-3 px-6 rounded-xl transition"
                  >
                    {state === 'sending' ? 'Sending…' : 'Send me the Playbook'}
                  </button>
                </form>
                {state === 'error' && (
                  <p className="text-sm text-red-600 mt-3">
                    Something went wrong — try again in a moment.
                  </p>
                )}
                <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-4 leading-relaxed">
                  Educational information, not legal or financial advice. We
                  email you the guide and a short course — nothing is sold, and
                  you can unsubscribe in one click.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
