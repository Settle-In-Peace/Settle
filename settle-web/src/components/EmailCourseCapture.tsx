'use client';

import { useState } from 'react';
import Link from 'next/link';
import { API_URL } from '@/lib/apiUrl';

/**
 * Low-commitment email capture for not-ready visitors — the fallback CTA when
 * the assessment ask is too big. Plugs into the existing nurture machinery
 * (POST /nurture/subscribe, source 'email-course'): subscribers get a real
 * 7-day educational course (one short email/day), one-click unsubscribe in
 * every email, CAN-SPAM address footer handled server-side.
 *
 * Visual hierarchy rule: this band must NEVER out-shout the primary blue
 * assessment CTA. Emerald = free educational resource, quieter than the
 * blue conversion band.
 */
export default function EmailCourseCapture({
  variant = 'band',
  context,
}: {
  /** 'band' = end-of-article/inline block; 'compact' = slimmer mid-article strip */
  variant?: 'band' | 'compact';
  /** optional human context, e.g. state name, woven into the copy */
  context?: string;
}) {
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
        body: JSON.stringify({ email: email.trim(), source: 'email-course' }),
      });
      setState(res.ok ? 'done' : 'error');
    } catch {
      setState('error');
    }
  }

  if (state === 'done') {
    return (
      <div className="my-8 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-5 text-center">
        <p className="font-bold text-emerald-900 dark:text-emerald-200 mb-1">
          Day 0 is on its way to {email}
        </p>
        <p className="text-sm text-emerald-800/80 dark:text-emerald-300/80">
          One short email a day for the next week. Every email has a one-click
          unsubscribe — no strings.
        </p>
      </div>
    );
  }

  const form = (
    <form onSubmit={submit} className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
      <label htmlFor={`email-course-${variant}`} className="sr-only">
        Email address
      </label>
      <input
        id={`email-course-${variant}`}
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="Your email address"
        className="flex-1 min-w-0 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
      />
      <button
        type="submit"
        disabled={state === 'sending'}
        className="shrink-0 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60"
      >
        {state === 'sending' ? 'Sending…' : 'Send me the free course'}
      </button>
    </form>
  );

  if (variant === 'compact') {
    return (
      <div className="my-8 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-5">
        <div className="flex flex-col gap-4">
          <div>
            <p className="font-bold text-emerald-950 dark:text-emerald-100 mb-1">
              Not ready to share your numbers? Start with the free 7-day email course.
            </p>
            <p className="text-sm text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed">
              The laws that protect you, the real cost of every debt-relief option, and
              word-for-word collector scripts — one short email a day, educational only.
            </p>
          </div>
          {form}
          {state === 'error' && (
            <p className="text-sm text-red-600 dark:text-red-400">
              Something went wrong — please try again.
            </p>
          )}
          <p className="text-xs text-emerald-900/60 dark:text-emerald-300/60">
            Free, no obligation. Educational content only — not legal or financial advice.
            Unsubscribe anytime with one click.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="my-8 rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-zinc-900 p-6 sm:p-8">
      <div className="max-w-xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 mb-2">
          Free 7-day email course
        </p>
        <h3 className="text-xl font-black text-black dark:text-white mb-2">
          Want to learn before you commit to anything{context ? ` — even in ${context}` : ''}?
        </h3>
        <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed mb-5">
          Seven short emails: your federal rights against collectors, why minimum payments
          are a trap, all four debt-relief paths compared honestly, a word-for-word script
          for collector calls, and a 10-minute triage budget. No credit check, no phone
          calls, no obligation — just the education, one day at a time.
        </p>
        {form}
        {state === 'error' && (
          <p className="text-sm text-red-600 dark:text-red-400 mt-3">
            Something went wrong — please try again.
          </p>
        )}
        <p className="text-xs text-zinc-500 dark:text-zinc-500 mt-4 leading-relaxed">
          By subscribing you agree to receive the 7-day educational email series from
          Settle In Peace. Educational content only — not legal, tax, or financial advice.
          Unsubscribe anytime with one click. Ready for real numbers instead?{' '}
          <Link href="/assessment" className="text-blue-600 dark:text-blue-400 underline">
            Take the free assessment
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
