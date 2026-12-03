'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Dashboard {
  partner: { businessName: string; vertical: string; referralCode: string; referralPath: string };
  totals: { referrals: number; anonymous: number; creditReady: number };
  referrals: { firstName: string; status: string; milestones: { status: string; at: string }[]; since: string }[];
}

const STATUS_LABELS: Record<string, string> = {
  registered: 'Signed up',
  debts_tracked: 'Tracking debts',
  letters_sent: 'Taking action',
  credit_ready: 'Credit-ready',
};

export default function PartnerDashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = localStorage.getItem('token') || localStorage.getItem('accessToken');
    setToken(t);
    if (!t) { setLoading(false); return; }
    const api = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';
    fetch(`${api}/referral-partners/me/dashboard`, { headers: { Authorization: `Bearer ${t}` } })
      .then(async (res) => {
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d.message || 'No partner profile on this account yet');
        }
        return res.json();
      })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (!token) {
    return (
      <main className="min-h-screen bg-slate-950 px-6 py-24 text-center text-slate-100">
        <p>You need to sign in first.</p>
        <Link href="/login?next=/partners/dashboard" className="mt-4 inline-block rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950">Sign in</Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-4xl px-6 py-14">
        <h1 className="text-3xl font-bold">Partner dashboard</h1>
        {loading && <p className="mt-6 text-slate-400">Loading…</p>}
        {error && (
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/60 p-6">
            <p className="text-slate-300">{error}</p>
            <Link href="/partners" className="mt-4 inline-block rounded-lg bg-emerald-500 px-5 py-2 font-semibold text-slate-950">Join the program</Link>
          </div>
        )}
        {data && (
          <>
            <div className="mt-8 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-6">
              <p className="text-sm text-slate-400">{data.partner.businessName} — your referral link</p>
              <p className="mt-2 select-all break-all rounded-lg bg-slate-900 px-4 py-3 font-mono text-lg text-emerald-300">
                settleinpeace.com{data.partner.referralPath}
              </p>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-4 text-center">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-3xl font-bold text-slate-100">{data.totals.referrals}</p>
                <p className="text-xs text-slate-400">Total referrals</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-3xl font-bold text-slate-100">{data.referrals.length}</p>
                <p className="text-xs text-slate-400">Sharing progress</p>
              </div>
              <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-4">
                <p className="text-3xl font-bold text-emerald-300">{data.totals.creditReady}</p>
                <p className="text-xs text-slate-400">Credit-ready</p>
              </div>
            </div>
            <h2 className="mt-10 text-xl font-semibold">Referred customers</h2>
            {data.referrals.length === 0 ? (
              <p className="mt-3 text-slate-400">
                Nobody sharing progress yet — share your link. Customers choose whether to share
                milestones with you when they sign up{data.totals.anonymous > 0 ? ` (${data.totals.anonymous} referred customer${data.totals.anonymous === 1 ? '' : 's'} preferred to stay private)` : ''}.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.referrals.map((r, i) => (
                  <li key={i} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-5 py-4">
                    <div>
                      <p className="font-medium text-slate-100">{r.firstName}</p>
                      <p className="text-xs text-slate-500">since {new Date(r.since).toLocaleDateString()}</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-sm font-semibold ${r.status === 'credit_ready' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
                      {STATUS_LABELS[r.status] || r.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-8 text-xs text-slate-500">
              You see first names and milestone status only for customers who explicitly consented to
              share their progress. You never see credit reports, scores, balances, or account details.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
