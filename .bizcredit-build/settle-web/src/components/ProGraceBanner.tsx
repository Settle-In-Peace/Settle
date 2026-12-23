'use client';

import { useEffect, useState } from 'react';
import { getAuthenticatedApi } from '@/lib/api';

/**
 * Monitoring-lapse grace countdown. When a member's credit-monitoring
 * enrollment ends, Pro continues for a grace window (server-controlled,
 * currently 14 days) — this banner makes the window visible and converts
 * it into an honest choice instead of a surprise cliff. Renders nothing
 * for anyone outside grace.
 */
export default function ProGraceBanner() {
  const [graceEndsAt, setGraceEndsAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const api = getAuthenticatedApi();
    api<{ graceEndsAt?: string | null }>('/dispute-pro/status', { method: 'GET' })
      .then((status) => setGraceEndsAt(status.graceEndsAt || null))
      .catch(() => null);
  }, []);

  if (!graceEndsAt) return null;

  const daysLeft = Math.max(0, Math.ceil((new Date(graceEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
  const endDate = new Date(graceEndsAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

  async function checkout() {
    setBusy(true);
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ url: string }>('/dispute-pro/checkout', { method: 'POST', body: JSON.stringify({}) });
      if (res.url) window.location.href = res.url;
    } catch {
      setBusy(false);
    }
  }

  return (
    <section className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-5 shadow-sm dark:border-amber-800 dark:bg-amber-950/40">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
        Settle Pro continues until {endDate} — {daysLeft} day{daysLeft === 1 ? '' : 's'} left
      </p>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-700 dark:text-zinc-300">
        Your credit-monitoring enrollment ended, so the included Pro access is winding down — everything keeps
        working until {endDate}. Your letters, timeline, and records stay yours forever either way. To keep
        escalation letters, lender matching, the SI coach, and SMS reminders going, subscribe direct at $19.99/mo
        or re-enroll in monitoring.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          onClick={checkout}
          disabled={busy}
          className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {busy ? 'Opening secure checkout…' : 'Keep Pro — $19.99/mo'}
        </button>
        <a
          href="/dashboard/credit/enroll"
          className="rounded-lg border border-amber-400 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-950"
        >
          Re-enroll in monitoring
        </a>
      </div>
    </section>
  );
}
