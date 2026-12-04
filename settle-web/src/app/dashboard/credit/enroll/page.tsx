'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';

const API = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';

type TermInfo = {
  amount: number;
  orgAmount?: number;
  discount?: number;
  installments?: number;
  monthsCount?: number;
  trialDays: number;
  initialAmount: number;
};
type Plan = {
  planId: string;
  name: string;
  includes: string;
  terms: Partial<Record<'monthly' | 'quarterly' | 'halfyearly' | 'annually', TermInfo>>;
};
type Step = 'plans' | 'identity' | 'verify' | 'payment' | 'done';

const TERM_LABEL: Record<string, string> = {
  monthly: 'Monthly',
  quarterly: 'Every 3 months',
  halfyearly: 'Every 6 months',
  annually: 'Annual',
};
const TERM_SUFFIX: Record<string, string> = {
  monthly: '/month',
  quarterly: ' every 3 months',
  halfyearly: ' every 6 months',
  annually: '/year',
};

const money = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Honest negative-option disclosure for a plan term (FTC ROSCA — the
 *  recurring charge must sit adjacent to the price). */
function billingCopy(t: TermInfo, term: string): string {
  const recur = `$${money(t.amount)}${TERM_SUFFIX[term] ?? ''}`;
  const base =
    t.trialDays > 0
      ? `$${money(t.initialAmount)} for a ${t.trialDays}-day trial, then ${recur}`
      : `${recur}`;
  return `${base} — recurring billing by the credit bureau partner (MyFreeScoreNow) until you cancel with them.`;
}

export default function EnrollPage() {
  const [token, setToken] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('plans');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [identity, setIdentity] = useState({
    firstName: '', lastName: '', addressLine1: '', city: '', region: '',
    postalCode: '', dob: '', ssn: '', number: '', password: '',
  });
  const [card, setCard] = useState({
    cardNumber: '', cvv: '', billingZip: '', expiryMonth: '', expiryYear: '', term: 'monthly',
  });

  const load = useCallback(async (t: string) => {
    const headers = { Authorization: `Bearer ${t}` };
    const [plansRes, statusRes] = await Promise.all([
      fetch(`${API}/credit-enrollment/plans`, { headers }),
      fetch(`${API}/credit-enrollment/status`, { headers }),
    ]);
    if (!plansRes.ok) throw new Error(`plans ${plansRes.status}`);
    const list = await plansRes.json();
    const planList: Plan[] = Array.isArray(list) ? list : [];
    setPlans(planList);
    if (statusRes.ok) {
      const st = await statusRes.json();
      // Resume mid-flow after a page reload — vendor identifiers live
      // server-side, so only the step matters here.
      if (st.step === 'payment-submitted') {
        setStep('done');
        setResumed(true);
      } else if (st.step === 'validated' || st.step === 'completed') {
        const p = planList.find((x) => x.planId === st.planId);
        if (p) setPlan(p);
        setStep('payment');
        setResumed(true);
      } else if (st.step === 'started' || st.step === 'link-sent') {
        const p = planList.find((x) => x.planId === st.planId);
        if (p) setPlan(p);
        setStep('verify');
        setResumed(true);
      } else if (st.step === 'failed' && st.planId) {
        const p = planList.find((x) => x.planId === st.planId);
        if (p) setPlan(p);
      }
    }
  }, []);

  useEffect(() => {
    const t = getToken();
    setToken(t);
    if (!t) return;
    load(t).catch(() =>
      setError('Could not load membership plans — try again in a moment.'),
    );
  }, [load]);

  const setI = (k: keyof typeof identity) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setIdentity((f) => ({ ...f, [k]: e.target.value }));
  const setC = (k: keyof typeof card) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setCard((f) => ({ ...f, [k]: e.target.value }));

  async function post(path: string, body?: Record<string, unknown>) {
    const res = await fetch(`${API}/credit-enrollment/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body ?? {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = Array.isArray(data.message) ? data.message.join(' ') : data.message;
      throw new Error(msg || `Step failed (${res.status})`);
    }
    return data;
  }

  async function submitIdentity() {
    setBusy(true); setError('');
    try {
      await post('start', {
        ...identity,
        ssn: identity.ssn.replace(/\D/g, ''),
        number: identity.number.replace(/\D/g, ''),
        consentURL: 'https://settleinpeace.com/dashboard/credit/enroll',
        planId: plan?.planId,
      });
      // Best-effort — the vendor may still require manual verification.
      await post('send-link', { subjectType: 'Email' }).catch(() => undefined);
      setStep('verify');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Enrollment start failed';
      setError(
        /consent/i.test(msg)
          ? 'Monitoring consent is required first — go back to the Credit Monitoring page, accept the consent, then return here.'
          : msg,
      );
    } finally { setBusy(false); }
  }

  async function confirmVerified() {
    setBusy(true); setError('');
    try {
      await post('validate-link');
      await post('complete');
      setStep('payment');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification not confirmed yet — click the link in your email first.');
    } finally { setBusy(false); }
  }

  async function submitPayment() {
    setBusy(true); setError('');
    try {
      await post('payment', {
        firstName: identity.firstName || undefined,
        lastName: identity.lastName || undefined,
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
      const msg = e instanceof Error ? e.message : 'Payment failed';
      // Truthful failure — a declined/failed payment means no membership.
      setError(
        `${msg} Your membership was not activated — no monitoring is active. You can fix the details and try again.`,
      );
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

  const monthly = plan?.terms?.monthly;
  const selectedTerm = plan?.terms?.[card.term as keyof Plan['terms']];

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <Link href="/dashboard/credit" className="text-sm text-blue-600 dark:text-blue-400">← Back to Credit Monitoring</Link>
      <h1 className="text-2xl font-bold text-black dark:text-white mt-3 mb-1">Credit Monitoring Enrollment</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
        Membership is provided and billed by our credit bureau partner, MyFreeScoreNow. Your information
        goes directly to them — Settle In Peace never stores your SSN or card number.
      </p>

      {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300">{error}</div>}

      {step === 'plans' && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-3">1. Choose your plan</h2>
          {plans.length === 0 && !error && <p className="text-sm text-zinc-500">Loading plans…</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            {plans.map((p) => {
              const m = p.terms?.monthly;
              if (!m) return null;
              return (
                <button
                  key={p.planId}
                  onClick={() => { setPlan(p); setStep('identity'); }}
                  className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-5 text-left hover:border-blue-500 transition-colors"
                >
                  <div className="font-semibold text-black dark:text-white">{p.name}</div>
                  <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                    {m.trialDays > 0 ? (
                      <>${money(m.initialAmount)}<span className="text-sm font-normal text-zinc-500"> for {m.trialDays} days, then </span>${money(m.amount)}<span className="text-sm font-normal text-zinc-500">/mo</span></>
                    ) : (
                      <>${money(m.amount)}<span className="text-sm font-normal text-zinc-500">/mo</span></>
                    )}
                  </div>
                  <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-2">{p.includes}</div>
                  <div className="text-xs text-zinc-500 mt-2">{billingCopy(m, 'monthly')}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 'identity' && plan && monthly && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-1">2. Verify your identity</h2>
          <p className="text-xs text-zinc-500 mb-3">
            Plan: {plan.name} — {billingCopy(monthly, 'monthly')} Federal law requires identity verification for credit report access.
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
          <h2 className="font-semibold text-black dark:text-white mb-3">{resumed ? 'Continue enrollment' : '3. Verify your identity'}</h2>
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
            {plan.name}: {selectedTerm ? <strong>{billingCopy(selectedTerm, card.term)}</strong> : null}
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            <input className={`${inputCls} sm:col-span-2`} placeholder="Card number *" value={card.cardNumber} onChange={setC('cardNumber')} autoComplete="off" inputMode="numeric" />
            <input className={inputCls} placeholder="CVV *" value={card.cvv} onChange={setC('cvv')} autoComplete="off" maxLength={4} inputMode="numeric" />
            <input className={inputCls} placeholder="Billing ZIP *" value={card.billingZip} onChange={setC('billingZip')} autoComplete="off" />
            <input className={inputCls} placeholder="Expiry month (1-12) *" value={card.expiryMonth} onChange={setC('expiryMonth')} inputMode="numeric" />
            <input className={inputCls} placeholder="Expiry year (e.g. 2028) *" value={card.expiryYear} onChange={setC('expiryYear')} inputMode="numeric" />
            <select className={inputCls} value={card.term} onChange={setC('term')}>
              {Object.keys(plan.terms).map((t) => {
                const ti = plan.terms[t as keyof Plan['terms']];
                if (!ti) return null;
                return (
                  <option key={t} value={t}>
                    {TERM_LABEL[t]} — ${money(ti.amount)}{TERM_SUFFIX[t]}
                    {ti.discount ? ` (${ti.discount}% off)` : ''}
                  </option>
                );
              })}
            </select>
          </div>
          {selectedTerm && selectedTerm.trialDays > 0 && (
            <p className="text-xs text-zinc-500 mb-3">
              Today you pay ${money(selectedTerm.initialAmount)}. Unless you cancel with MyFreeScoreNow before
              the {selectedTerm.trialDays}-day trial ends, the recurring charge of ${money(selectedTerm.amount)}
              {TERM_SUFFIX[card.term]} begins automatically.
            </p>
          )}
          <button
            onClick={submitPayment}
            disabled={busy || card.cardNumber.replace(/\D/g, '').length < 13 || card.cvv.length < 3 || !card.billingZip || !card.expiryMonth || !card.expiryYear}
            className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Processing…' : `Start membership — ${selectedTerm ? `$${money(selectedTerm.initialAmount ?? selectedTerm.amount)} today` : ''}`}
          </button>
        </div>
      )}

      {step === 'done' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-6">
          <h2 className="font-semibold text-emerald-800 dark:text-emerald-200 mb-2">Membership submitted</h2>
          <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-4">
            Your credit monitoring membership is being activated. Your first report and ongoing monitoring
            appear on your dashboard once the bureau partner confirms the account — this usually takes a
            few minutes. Monitoring status is always visible on your Credit Monitoring page.
          </p>
          <Link href="/dashboard/credit" className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white inline-block">Go to Credit Monitoring</Link>
        </div>
      )}
    </div>
  );
}
