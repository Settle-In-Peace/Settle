'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';

const VERTICAL_OPTIONS = [
  { value: 'auto_dealer', label: 'Auto dealership' },
  { value: 'real_estate', label: 'Real estate' },
  { value: 'mortgage', label: 'Mortgage broker / lender' },
  { value: 'loan_officer', label: 'Loan officer' },
  { value: 'attorney', label: 'Attorney (bankruptcy / consumer)' },
  { value: 'landlord', label: 'Landlord / property management' },
  { value: 'lender', label: 'Lender / financing company' },
  { value: 'insurance', label: 'Insurance agency' },
  { value: 'home_improvement', label: 'Solar / home improvement' },
  { value: 'credit_union', label: 'Credit union / community bank' },
  { value: 'tax_prep', label: 'Tax preparation' },
  { value: 'other', label: 'Other' },
];

export default function PartnerSignup() {
  const [token, setToken] = useState<string | null>(null);
  const [form, setForm] = useState({ businessName: '', vertical: 'auto_dealer', contactName: '', website: '', city: '', state: '', recruitingRepCode: '' });
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [partner, setPartner] = useState<{ referralCode: string; referralPath: string } | null>(null);

  useEffect(() => {
    setToken(getToken());
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('submitting');
    setError('');
    try {
      const api = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';
      const res = await fetch(`${api}/referral-partners/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || `Signup failed (${res.status})`);
      }
      setPartner(await res.json());
      setStatus('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
      setStatus('error');
    }
  }

  if (!token) {
    return (
      <div id="signup" className="mt-14 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8 text-center">
        <h2 className="text-2xl font-semibold">Become a referral partner</h2>
        <p className="mt-2 text-slate-300">Sign in or create a free account first — your partner dashboard lives there.</p>
        <Link href="/login?next=/partners" className="mt-5 inline-block rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400">
          Sign in / create account
        </Link>
      </div>
    );
  }

  if (status === 'done' && partner) {
    return (
      <div id="signup" className="mt-14 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8">
        <h2 className="text-2xl font-semibold text-emerald-300">You&apos;re in.</h2>
        <p className="mt-3 text-slate-200">Your referral link:</p>
        <p className="mt-2 select-all rounded-lg bg-slate-900 px-4 py-3 font-mono text-lg text-emerald-300">
          settleinpeace.com{partner.referralPath}
        </p>
        <p className="mt-4 text-sm text-slate-400">
          Share it with every customer you have to decline. Track their milestones on your{' '}
          <Link href="/partners/dashboard" className="text-emerald-400 underline">partner dashboard</Link>.
        </p>
      </div>
    );
  }

  return (
    <div id="signup" className="mt-14 rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-8">
      <h2 className="text-2xl font-semibold">Become a referral partner — free</h2>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="text-sm text-slate-300">Business name *</span>
          <input required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" placeholder="Metro Auto Sales" />
        </label>
        <label className="block">
          <span className="text-sm text-slate-300">Industry *</span>
          <select value={form.vertical} onChange={(e) => setForm({ ...form, vertical: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100">
            {VERTICAL_OPTIONS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm text-slate-300">Your name</span>
          <input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" />
        </label>
        <label className="block">
          <span className="text-sm text-slate-300">Website</span>
          <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" placeholder="https://" />
        </label>
        <label className="block">
          <span className="text-sm text-slate-300">City, State</span>
          <div className="mt-1 flex gap-2">
            <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-2/3 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" placeholder="City" />
            <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="w-1/3 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" placeholder="CA" maxLength={2} />
          </div>
        </label>
        <label className="block sm:col-span-2">
          <span className="text-sm text-slate-300">Sales rep code <span className="text-slate-500">(optional)</span></span>
          <input value={form.recruitingRepCode} onChange={(e) => setForm({ ...form, recruitingRepCode: e.target.value.toUpperCase() })}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" placeholder="If a Settle In Peace representative gave you one" maxLength={24} />
          <span className="mt-1 block text-xs text-slate-500">Used only to attribute your partner account to the representative who helped you sign up.</span>
        </label>
        {status === 'error' && <p className="sm:col-span-2 text-sm text-red-400">{error}</p>}
        <div className="sm:col-span-2">
          <button type="submit" disabled={status === 'submitting'}
            className="rounded-lg bg-emerald-500 px-6 py-3 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
            {status === 'submitting' ? 'Creating…' : 'Get my referral link'}
          </button>
        </div>
      </form>
    </div>
  );
}
