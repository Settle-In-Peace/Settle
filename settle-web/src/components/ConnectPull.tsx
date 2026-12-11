'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthenticatedApi } from '../lib/api';

/**
 * One-time credentialed report pull. The member's IdentityIQ username/password
 * are used once server-side and never stored — copy must stay honest about this.
 */
export function ConnectPull({ onError }: { onError?: (msg: string) => void }) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pull = async () => {
    setBusy(true);
    setError('');
    try {
      const api = getAuthenticatedApi();
      const result = await api<{ id: string; tradelines?: unknown[] }>('/report-pull/connect', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password, consent }),
      });
      // clear the password field immediately — it is never needed again
      setPassword('');
      if (result?.id) {
        router.push(`/dashboard/disputes?import=${result.id}`);
      } else {
        throw new Error('Pull finished without a report — try the PDF import instead.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not pull your report — try again or use the PDF import.';
      setError(msg);
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
      <h3 className="font-semibold text-zinc-900 dark:text-white">Pull my report automatically</h3>
      <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
        Enter the username and password you created when you enrolled at IdentityIQ. We use them
        <strong> once</strong> to pull your report into your scan — they are never stored, never logged,
        and you can change them afterwards if you prefer.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input
          type="text"
          autoComplete="off"
          placeholder="IdentityIQ username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
        />
        <input
          type="password"
          autoComplete="new-password"
          placeholder="IdentityIQ password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
        />
      </div>
      <label className="mt-3 flex items-start gap-2 text-xs text-zinc-600 dark:text-zinc-400">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
        <span>
          I authorize Settle In Peace to access my IdentityIQ member account <strong>one time</strong> on my
          behalf to retrieve my own credit report. I understand my password is used only for this pull and is
          never stored.
        </span>
      </label>
      {error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
      <button
        onClick={pull}
        disabled={busy || !username.trim() || !password || !consent}
        className="mt-3 w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {busy ? 'Pulling your report — this takes up to a minute…' : 'Connect & pull my report →'}
      </button>
    </div>
  );
}
