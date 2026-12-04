'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';

type Plan = { planId: string; name: string; price: string | number; trial?: string };
type Step = 'plans' | 'identity' | 'verify' | 'payment' | 'done';

export default function EnrollPage() {
  const [token, setToken] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('plans');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [correlationId, setCorrelationId] = useState('');
  const [subjectIdentifier, setSubjectIdentifier] = useState('');
  const [identity, setIdentity] = useState({
    firstName: '', lastName: '', addressLine1: '', city: '', region: '',
    postalCode: '', dob: '', ssn: '', number: '', password: '',
  });
  const [card, setCard] = useState({
    cardNumber: '', cvv: '', billingZip: '', expiryMonth: '', expiryYear: '', term: 'monthly',
  });

  useEffect(() => {
    const t = getToken();
    setToken(t);
    if (!t) return;
    fetch(`${API}/credit-enrollment/plans`, { headers: { Authorization: `Bearer ${t}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`plans ${r.status}`))))
      .then((data) => setPlans(Array.isArray(data) ? data : []))
      .catch(() => setError('Could not load membership plans — try again in a moment.'));
  }, []);

  const setI = (k: keyof typeof identity) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setIdentity((f) => ({ ...f, [k]: e.target.value }));
  const setC = (k: keyof typeof card) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setCard((f) => ({ ...f, [k]: e.target.value }));

  async function post(path: string, body: Record<string, unknown>) {
    const res = await fetch(`${API}/credit-enrollment/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Step failed (${res.status})`);
    return data;
  }

  async function submitIdentity() {
    setBusy(true); setError('');
    try {
      const out = await post('start', {
        ...identity,
        ssn: identity.ssn.replace(/\D/g, ''),
        number: identity.number.replace(/\D/g, ''),
        consentURL: 'https://settleinpeace.com/dashboard/credit/enroll',
        planId: plan?.planId,
      });
      const cid = out.correlationId ?? out.correlation_id ?? out.id;
      const sid = out.subjectIdentifier ?? out.subject_identifier ?? '';
      setCorrelationId(cid); setSubjectIdentifier(sid);
      await post('send-link', {
        correlationId: cid,
        subjectIdentifier: sid,
        subjectType: 'Email',
        redirectUrl: 'https://settleinpeace.com/dashboard/credit',
      }).catch(() => undefined); // link send is best-effort; vendor may still require manual verification
      setStep('verify');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enrollment start failed');
    } finally { setBusy(false); }
  }

  async function confirmVerified() {
    setBusy(true); setError('');
    try {
      await post('validate-link', { correlationId });
      await post('complete', { correlationId });
      setStep('payment');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification not confirmed yet — click the link in your email first.');
    } finally { setBusy(false); }
  }

  async function submitPayment() {
    setBusy(true); setError('');
    try {
      await post('payment', {
        correlationId,
        firstName: identity.firstName,
        lastName: identity.lastName,
        cardNumber: card.cardNumber.replace(/\D/g, ''),
        cvv: card.cvv,
        billingZip: card.billingZip,
        expiryMonth: parseInt(card.expiryMonth, 10),
        expiryYear: parseInt(card.expiryYear, 10),
        term: card.term,
        installment: false,
      });
      setStep('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment failed');
    } finally { setBusy(false); }
  }

  const inputCls =
    'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-black dark:text-white placeholder-zinc-400';

  if (!token) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center">
        <p className="text-zinc-600 dark:text-zinc-400 mb-4">Sign in to enroll in credit monitoring.</p>
        <Link href="/login?next=/dashboard/credit/enroll" className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white">Sign in</Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <Link href="/dashboard/credit" className="text-sm text-blue-600 dark:text-blue-400">← Back to Credit Monitoring</Link>
      <h1 className="text-2xl font-bold text-black dark:text-white mt-3 mb-1">Credit Monitoring Enrollment</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
        Membership is provided and billed by our credit bureau partner. Your information goes directly to them —
        Settle In Peace never stores your SSN or card number.
      </p>

      {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300">{error}</div>}

      {step === 'plans' && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-3">1. Choose your plan</h2>
          {plans.length === 0 && !error && <p className="text-sm text-zinc-500">Loading plans…</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            {plans.map((p) => (
              <button
                key={p.planId}
                onClick={() => { setPlan(p); setStep('identity'); }}
                className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-5 text-left hover:border-blue-500 transition-colors"
              >
                <div className="font-semibold text-black dark:text-white">{p.name || 'Credit Monitoring'}</div>
                <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                  ${p.price}<span className="text-sm font-normal text-zinc-500">/mo</span>
                </div>
                {p.trial && <div className="text-xs text-zinc-500 mt-1">{String(p.trial)}</div>}
                <div className="text-xs text-zinc-500 mt-2">Recurring monthly membership — cancel anytime.</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 'identity' && plan && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-1">2. Verify your identity</h2>
          <p className="text-xs text-zinc-500 mb-3">
            Plan: {plan.name} — ${String(plan.price)}/mo recurring, cancel anytime. Federal law requires identity verification for credit report access.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            <input className={inputCls} placeholder="First name *" value={identity.firstName} onChange={setI('firstName')} autoComplete="off" />
            <input className={inputCls} placeholder="Last name *" value={identity.lastName} onChange={setI('lastName')} autoComplete="off" />
            <input className={inputCls} placeholder="Street address *" value={identity.addressLine1} onChange={setI('addressLine1')} autoComplete="off" />
            <input className={inputCls} placeholder="City *" value={identity.city} onChange={setI('city')} autoComplete="off" />
            <input className={inputCls} placeholder="State (2 letters, e.g. CA) *" value={identity.region} onChange={setI('region')} maxLength={2} autoComplete="off" />
            <input className={inputCls} placeholder="ZIP *" value={identity.postalCode} onChange={setI('postalCode')} autoComplete="off" />
            <input className={inputCls} placeholder="Date of birth MM/DD/YYYY *" value={identity.dob} onChange={setI('dob')} autoComplete="off" />
            <input className={inputCls} placeholder="Mobile number (10 digits) *" value={identity.number} onChange={setI('number')} autoComplete="off" />
            <input className={inputCls} type="password" placeholder="SSN (9 digits, no dashes) *" value={identity.ssn} onChange={setI('ssn')} autoComplete="off" />
            <input className={inputCls} type="password" placeholder="Create member password (8+ chars) *" value={identity.password} onChange={setI('password')} autoComplete="new-password" />
          </div>
          <p className="text-xs text-zinc-500 mb-4">The member password is for your credit bureau partner account — separate from your Settle In Peace password.</p>
          <button
            onClick={submitIdentity}
            disabled={busy || !identity.firstName || !identity.lastName || identity.ssn.replace(/\D/g, '').length !== 9 || !identity.dob || !identity.number || identity.password.length < 8 || !identity.addressLine1 || !identity.city || identity.region.length !== 2 || !identity.postalCode}
            className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Submitting…' : 'Submit & send verification'}
          </button>
        </div>
      )}

      {step === 'verify' && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-3">3. Verify your identity</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-4">
            We sent a verification link to your email. Click that link, then return here and continue.
          </p>
          <button onClick={confirmVerified} disabled={busy} className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? 'Checking…' : "I've verified — continue"}
          </button>
        </div>
      )}

      {step === 'payment' && plan && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-1">4. Payment</h2>
          <p className="text-xs text-zinc-500 mb-3">
            {plan.name}: <strong>${String(plan.price)}/month</strong> recurring — cancel anytime. Billed by the credit bureau partner.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            <input className={`${inputCls} sm:col-span-2`} placeholder="Card number *" value={card.cardNumber} onChange={setC('cardNumber')} autoComplete="off" inputMode="numeric" />
            <input className={inputCls} placeholder="CVV *" value={card.cvv} onChange={setC('cvv')} autoComplete="off" maxLength={4} inputMode="numeric" />
            <input className={inputCls} placeholder="Billing ZIP *" value={card.billingZip} onChange={setC('billingZip')} autoComplete="off" />
            <input className={inputCls} placeholder="Expiry month (1-12) *" value={card.expiryMonth} onChange={setC('expiryMonth')} inputMode="numeric" />
            <input className={inputCls} placeholder="Expiry year (e.g. 2028) *" value={card.expiryYear} onChange={setC('expiryYear')} inputMode="numeric" />
            <select className={inputCls} value={card.term} onChange={setC('term')}>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="halfyearly">Every 6 months</option>
              <option value="annually">Annual</option>
            </select>
          </div>
          <button
            onClick={submitPayment}
            disabled={busy || card.cardNumber.replace(/\D/g, '').length < 13 || card.cvv.length < 3 || !card.billingZip || !card.expiryMonth || !card.expiryYear}
            className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Processing…' : `Start membership — $${String(plan.price)}/mo`}
          </button>
        </div>
      )}

      {step === 'done' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-6">
          <h2 className="font-semibold text-emerald-800 dark:text-emerald-200 mb-2">Membership submitted</h2>
          <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-4">
            Your credit monitoring membership is being activated. Your first report and ongoing monitoring will appear on your dashboard once the bureau partner confirms the account.
          </p>
          <Link href="/dashboard/credit" className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white inline-block">Go to Credit Monitoring</Link>
        </div>
      )}
    </div>
  );
}
