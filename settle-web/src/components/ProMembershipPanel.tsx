'use client';

import { useEffect, useState } from 'react';
import { getAuthenticatedApi } from '@/lib/api';

type ProStatus = {
  entitled?: boolean;
  entitledViaMonitoring?: boolean;
  status?: string | null;
  canceledAt?: string | null;
};

/**
 * Self-serve subscription management for direct Settle Pro subscribers.
 * COMPLIANCE-CRITICAL: "cancel anytime" is in the product copy, so the
 * cancel path must be discoverable and one click — a retention-via-friction
 * maze is exactly what state AGs prosecute subscription businesses for.
 * Monitoring-path members have no card billing here and get the honest
 * explanation instead of a dead button.
 */
export default function ProMembershipPanel() {
  const [status, setStatus] = useState<ProStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const api = getAuthenticatedApi();
        const st = await api<ProStatus>('/dispute-pro/status', { method: 'GET' });
        setStatus(st);
      } catch { /* panel is informational — never block the page */ }
    })();
  }, []);

  async function manageBilling() {
    setBusy(true);
    setError('');
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ url?: string }>('/stripe/billing-portal', { method: 'POST', body: JSON.stringify({}) });
      if (res.url) window.location.href = res.url;
      else throw new Error('Billing portal unavailable');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Billing portal unavailable right now');
      setBusy(false);
    }
  }

  if (!status?.entitled) return null;

  // Monitoring-path: no card billing exists here — say so honestly.
  if (status.entitledViaMonitoring && !status.status) {
    return (
      <section className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Settle Pro membership</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
          Included with your credit-monitoring membership — no separate card billing here. Pro stays active while your monitoring membership does.
        </p>
      </section>
    );
  }

  if (!status.status || !['active', 'trialing'].includes(status.status)) return null;

  return (
    <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Settle Pro membership — active</p>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
          Founding rate $19.99/mo, locked for as long as you stay subscribed. Cancel anytime — access continues to the end of the paid period.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={manageBilling}
          disabled={busy}
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {busy ? 'Opening…' : 'Manage or cancel billing'}
        </button>
        {error ? <p className="text-xs text-red-600 dark:text-red-400">{error}</p> : null}
      </div>
    </section>
  );
}
