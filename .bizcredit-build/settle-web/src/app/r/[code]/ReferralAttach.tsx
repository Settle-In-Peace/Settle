'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';
import { storePartnerCode } from '@/lib/partnerReferral';

export default function ReferralAttach({ code, businessName }: { code: string; businessName: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [firstName, setFirstName] = useState('');
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    // Persist the partner code so registration or login can auto-attach it —
    // the consumer should never have to return to this page just to be counted.
    storePartnerCode(code);
    setToken(getToken());
  }, [code]);

  async function attach(e: React.FormEvent) {
    e.preventDefault();
    setState('submitting');
    setError('');
    try {
      const api = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';
      const res = await fetch(`${api}/referral-partners/track/${encodeURIComponent(code)}/attach`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ consentToShare: consent, firstName: firstName || undefined }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.message || 'Could not link your account');
      }
      setState('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setState('error');
    }
  }

  if (!token) {
    return (
      <div className="mt-10 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8 text-center">
        <h2 className="text-2xl font-semibold">Start here — it&apos;s free</h2>
        <p className="mt-2 text-slate-300">Create your account, then come back to this page to link up with {businessName}.</p>
        <div className="mt-5 flex justify-center gap-3">
          <Link href={`/register?next=/r/${code}`} className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400">
            Create free account
          </Link>
          <Link href={`/login?next=/r/${code}`} className="rounded-lg border border-slate-700 px-6 py-3 font-semibold text-slate-200 hover:border-slate-500">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  if (state === 'done') {
    return (
      <div className="mt-10 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8">
        <h2 className="text-2xl font-semibold text-emerald-300">You&apos;re set.</h2>
        <p className="mt-2 text-slate-200">Your first move: take the 3-minute assessment, then import your credit report — your debts will organize themselves.</p>
        <div className="mt-5 flex gap-3">
          <Link href="/assessment" className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400">Take the assessment</Link>
          <Link href="/relief-options" className="rounded-lg border border-slate-700 px-6 py-3 font-semibold text-slate-200 hover:border-slate-500">See your options first</Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={attach} className="mt-10 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8">
      <h2 className="text-2xl font-semibold">Link your account</h2>
      <label className="mt-5 block">
        <span className="text-sm text-slate-300">First name (optional — it&apos;s all they ever see)</span>
        <input value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60}
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" />
      </label>
      <label className="mt-4 flex items-start gap-3 text-sm text-slate-300">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
        <span>
          Share only my progress milestones (for example: report imported, monitoring active, dispute
          round sent or completed, and number of items deleted) with <strong>{businessName}</strong> so
          they know when to check in with me. They never see my credit report, score, balances, creditor
          names, account details, or dispute notes. This is optional, off by default, and I can revoke it
          anytime in Settings.
        </span>
      </label>
      {state === 'error' && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <button type="submit" disabled={state === 'submitting'}
        className="mt-5 rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
        {state === 'submitting' ? 'Linking…' : 'Link my account and start'}
      </button>
    </form>
  );
}
