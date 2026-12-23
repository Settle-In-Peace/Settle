'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getStoredToken, getStoredUser } from '@/lib/authUtils';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';

type ReconcileResult = {
  matched: number;
  alreadyActive: number;
  unmatched: string[];
  matchedIds?: string[];
  note?: string;
};

/**
 * Staff tool — reconcile hosted IdentityIQ enrollments against the
 * affiliate conversion report. Every enrollment's checkout link carries
 * subid = the enrollment row id, so the partner conversion report is a
 * list of those ids. Paste the report in any format (CSV, spreadsheet
 * cells, plain text); every UUID found is matched. Pending enrollments
 * whose subids appear flip active; anything else is reported back.
 */
export default function CreditReconcilePage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ReconcileResult | null>(null);

  useEffect(() => {
    const token = getStoredToken();
    const user = getStoredUser();
    if (!token || !user) {
      router.push('/login');
      return;
    }
    const parsed = typeof user === 'string' ? JSON.parse(user) : user;
    if (parsed.role !== 'admin') {
      router.push('/dashboard');
      return;
    }
    setReady(true);
  }, [router]);

  async function reconcile() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const token = getStoredToken();
      const res = await fetch(`${API}/admin/credit-enrollments/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Reconciliation failed (${res.status})`);
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reconciliation failed');
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold text-black dark:text-white mb-2">
        Credit Enrollment Reconciliation
      </h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
        Paste the IdentityIQ affiliate conversion report below — any format works. Every
        conversion subid in it is matched to a pending enrollment, and matching enrollments
        activate immediately. Run this once per business day.
      </p>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        placeholder="Paste the conversion report here — CSV, spreadsheet cells, or plain text. Subids (UUIDs) are extracted automatically."
        className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-3 text-sm text-black dark:text-white placeholder-zinc-400 font-mono"
      />

      <div className="mt-4 flex items-center gap-4">
        <button
          onClick={reconcile}
          disabled={busy || !text.trim()}
          className="rounded-xl bg-blue-600 px-6 py-2.5 font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Reconciling…' : 'Reconcile'}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      {result && (
        <div className="mt-6 rounded-xl border border-zinc-200 dark:border-zinc-700 p-5">
          <h2 className="font-semibold text-black dark:text-white mb-3">Result</h2>
          <ul className="text-sm text-zinc-600 dark:text-zinc-400 space-y-1">
            <li>
              <strong className="text-emerald-600">{result.matched}</strong> enrollments activated
            </li>
            <li>
              <strong>{result.alreadyActive}</strong> already active (no change)
            </li>
            <li>
              <strong className={result.unmatched.length ? 'text-amber-600' : ''}>
                {result.unmatched.length}
              </strong>{' '}
              subids unmatched — no pending enrollment with that id
            </li>
          </ul>
          {result.note && <p className="text-sm text-zinc-500 mt-2">{result.note}</p>}
          {!!result.unmatched.length && (
            <details className="mt-3">
              <summary className="text-xs text-zinc-500 cursor-pointer">Unmatched subids</summary>
              <pre className="mt-2 text-xs font-mono text-zinc-500 whitespace-pre-wrap">
                {result.unmatched.join('\n')}
              </pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
