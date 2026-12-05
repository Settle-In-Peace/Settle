'use client';

import { useEffect, useState } from 'react';
import { getAuthenticatedApi } from '../lib/api';

type Status = {
  entitled: boolean;
  consentText: string;
  subscription?: {
    status: string;
    phone: string;
    alertsEnabled: boolean;
    billingReviewNeeded?: boolean;
  } | null;
};

/** Compact settings surface for the optional paid SMS dispute-alert add-on. */
export default function SmsAlertsManage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState('');
  const [resumeConsent, setResumeConsent] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const api = getAuthenticatedApi();
    const result = await api<Status>('/sms-alerts/status', { method: 'GET' });
    setStatus(result);
  };

  useEffect(() => {
    load().catch(() => setStatus(null));
  }, []);

  if (!status?.subscription) return null;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError('');
    setMessage('');
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy('');
    }
  };

  const openBillingPortal = () => run('portal', async () => {
    const api = getAuthenticatedApi();
    const result = await api<{ url?: string }>('/stripe/billing-portal', { method: 'POST', body: JSON.stringify({}) });
    if (!result.url) throw new Error('Billing portal URL was not returned.');
    window.location.href = result.url;
  });

  const disable = () => run('disable', async () => {
    const api = getAuthenticatedApi();
    const result = await api<{ message?: string }>('/sms-alerts/disable', { method: 'POST', body: JSON.stringify({}) });
    setResumeConsent(false);
    setMessage(result.message || 'SMS alerts disabled.');
  });

  const resume = () => run('resume', async () => {
    const api = getAuthenticatedApi();
    const result = await api<{ message?: string }>('/sms-alerts/resume', {
      method: 'POST',
      body: JSON.stringify({ consent: resumeConsent }),
    });
    setResumeConsent(false);
    setMessage(result.message || 'SMS alerts are active again.');
  });

  const canResume = !status.subscription.alertsEnabled && ['active', 'trialing'].includes(status.subscription.status);

  return (
    <div className="mt-5 rounded-md border border-zinc-200 dark:border-zinc-700 p-4 bg-white dark:bg-zinc-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium text-black dark:text-white">Dispute SMS alerts add-on</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {status.entitled ? 'Active' : `Status: ${status.subscription.status}`} · {status.subscription.phone}. Deadline reminders only; no outcome promises.
          </p>
          {status.subscription.billingReviewNeeded ? (
            <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">A STOP request was honored. Billing follow-up is being reviewed.</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={openBillingPortal}
            disabled={busy === 'portal'}
            className="px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            {busy === 'portal' ? 'Opening...' : 'Manage / cancel billing'}
          </button>
          {status.subscription.alertsEnabled ? (
            <button
              onClick={disable}
              disabled={busy === 'disable'}
              className="px-3 py-2 text-sm rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950 disabled:opacity-50"
            >
              {busy === 'disable' ? 'Pausing...' : 'Pause alerts'}
            </button>
          ) : null}
        </div>
      </div>
      {canResume ? (
        <div className="mt-4 rounded-md bg-zinc-50 dark:bg-zinc-800 p-3">
          <label className="flex items-start gap-3 text-sm leading-5 text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={resumeConsent}
              onChange={(e) => setResumeConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-zinc-300 text-blue-600"
            />
            <span>{status.consentText}</span>
          </label>
          <button
            onClick={resume}
            disabled={!resumeConsent || busy === 'resume'}
            className="mt-3 px-3 py-2 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy === 'resume' ? 'Resuming...' : 'Resume alerts'}
          </button>
        </div>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-300">{message}</p> : null}
    </div>
  );
}
