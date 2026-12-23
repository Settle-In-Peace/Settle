'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';
import { getProfile } from '@/lib/api';
import { EmailVerificationPrompt } from '@/components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequired, isEmailVerificationRequiredPayload } from '@/lib/emailVerification';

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
  hostedEnrollUrl?: string;
  hostedOnly?: boolean;
  provider?: string;
};
type Step = 'plans' | 'identity' | 'verify' | 'payment' | 'done' | 'hosted';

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

/** Vendor assets + official policy links, keyed by provider. */
const PROVIDER_LINKS: Record<string, { terms: string; privacy: string; cancel?: string; refund?: string }> = {
  IdentityIQ: {
    terms: 'https://www.idiq.com/terms-of-service',
    privacy: 'https://www.idiq.com/privacy-policy',
    cancel: 'https://www.identityiq.com/articles/how-to-cancel-identityiq',
  },
  MyFreeScoreNow: {
    terms: 'https://app.myfreescorenow.com/term-condition',
    privacy: 'https://app.myfreescorenow.com/privacy-policy',
    cancel: 'https://app.myfreescorenow.com/cancel-policy',
    refund: 'https://app.myfreescorenow.com/refund-policy',
  },
};
const MFSN = {
  logo: 'https://app.myfreescorenow.com/assets/MFSN_Logo2-CCC917tW.svg',
  ...(PROVIDER_LINKS.MyFreeScoreNow as { terms: string; privacy: string; cancel?: string; refund?: string }),
};

/** Verbatim Offer Details copy from the vendor's hosted enrollment page —
 *  the price slot is filled from the selected plan term. Required by the
 *  MFSN User Experience Guidelines for API-based enrollment. */
function offerDetails(p: Plan, termKey: string): string {
  const providerToken = p.provider ?? 'Partner';
  const t = p.terms[termKey as keyof Plan['terms']];
  if (!t) return '';
  const trial =
    t.trialDays > 0
      ? `$${money(t.initialAmount)} For The First ${t.trialDays} Days, Then `
      : '';
  return `Get All 3-Bureau Scores And Report Now! New 3-Bureau Report Included Monthly. ${trial}${providerToken} Credit Monitoring Membership Fee Of $${money(t.amount)}${TERM_SUFFIX[termKey]} Charged. Payments Are Non-Refundable.`;
}

/** Honest negative-option disclosure for a plan term (FTC ROSCA — the
 *  recurring charge must sit adjacent to the price). */
function billingCopy(t: TermInfo, term: string, providerName = 'the credit bureau partner'): string {
  const recur = `$${money(t.amount)}${TERM_SUFFIX[term] ?? ''}`;
  const base =
    t.trialDays > 0
      ? `$${money(t.initialAmount)} for a ${t.trialDays}-day trial, then ${recur}`
      : `${recur}`;
  return `${base} — recurring billing by the credit bureau partner (${providerName}) until you cancel with them.`;
}

export default function EnrollPage() {
  const [token, setToken] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('plans');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showSsn, setShowSsn] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [identity, setIdentity] = useState({
    firstName: '', lastName: '', addressLine1: '', city: '', region: '',
    postalCode: '', dob: '', ssn: '', number: '', password: '',
  });
  const [card, setCard] = useState({
    cardNumber: '', cvv: '', billingZip: '', expiryMonth: '', expiryYear: '', term: 'monthly',
  });
  const [consentShare, setConsentShare] = useState(false);
  const [consentRecurring, setConsentRecurring] = useState(false);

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
      const resumePlan = st.planId ? planList.find((x) => x.planId === st.planId) : undefined;
      if (resumePlan?.hostedOnly) {
        setPlan(resumePlan);
        if (st.step === 'pending-verification') { setStep('done'); setResumed(true); }
        return;
      }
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
    // Plans can only fail transiently (network/cold start — the catalog is
    // static server-side), so retry once before surfacing an error.
    load(t).catch(() =>
      new Promise((r) => setTimeout(r, 2000))
        .then(() => load(t))
        .catch(() =>
          setError('Could not load membership plans — try again in a moment.'),
        ),
    );
    // Pre-fill what the account already knows — fewer fields to type.
    getProfile(t)
      .then((p) => {
        if (!p || typeof p !== 'object') return;
        setIdentity((f) => ({
          ...f,
          firstName: f.firstName || String(p.firstName ?? ''),
          lastName: f.lastName || String(p.lastName ?? ''),
          addressLine1: f.addressLine1 || String(p.addressLine1 ?? p.address ?? ''),
          city: f.city || String(p.city ?? ''),
          region: f.region || String(p.region ?? p.state ?? ''),
          postalCode: f.postalCode || String(p.postalCode ?? p.zip ?? ''),
        }));
      })
      .catch(() => undefined);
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
      if (isEmailVerificationRequiredPayload(data)) announceEmailVerificationRequired();
      const msg = Array.isArray(data.message) ? data.message.join(' ') : typeof data.message === 'string' ? data.message : '';
      const err = new Error(msg || `Step failed (${res.status})`) as Error & { status?: number; data?: Record<string, unknown> };
      err.status = res.status;
      err.data = data as Record<string, unknown>;
      throw err;
    }
    return data;
  }

  async function submitIdentity() {
    setBusy(true); setError(''); setVerificationRequired(false);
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
      if (isEmailVerificationRequired(e)) {
        setVerificationRequired(true);
        setError('');
        return;
      }
      const msg = e instanceof Error ? e.message : 'Enrollment start failed';
      setError(
        /consent/i.test(msg)
          ? 'Monitoring consent is required first — go back to the Credit Monitoring page, accept the consent, then return here.'
          : /not allowed for test usage/i.test(msg) && plan?.hostedEnrollUrl
            ? 'Instant enrollment is temporarily unavailable — use the direct enrollment link below to finish on our partner site.'
            : msg,
      );
    } finally { setBusy(false); }
  }

  async function confirmVerified() {
    setBusy(true); setError(''); setVerificationRequired(false);
    try {
      await post('validate-link');
      await post('complete');
      setStep('payment');
    } catch (e) {
      if (isEmailVerificationRequired(e)) {
        setVerificationRequired(true);
        setError('');
      } else {
        setError(e instanceof Error ? e.message : 'Verification not confirmed yet — click the link in your email first.');
      }
    } finally { setBusy(false); }
  }

  // Zero-click verification: while the user is on the verify step, poll
  // validate-link silently — when the vendor-side check completes, advance
  // to payment without making them press anything.
  useEffect(() => {
    if (step !== 'verify') return;
    let cancelled = false;
    const tick = async () => {
      try {
        await post('validate-link');
        await post('complete');
        if (!cancelled) setStep('payment');
      } catch {
        // not verified yet — keep polling
      }
    };
    const timer = setInterval(tick, 15000);
    const first = setTimeout(tick, 4000);
    return () => { cancelled = true; clearInterval(timer); clearTimeout(first); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function submitPayment() {
    setBusy(true); setError(''); setVerificationRequired(false);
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
      if (isEmailVerificationRequired(e)) {
        setVerificationRequired(true);
        setError('');
        return;
      }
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
  const providerName = (plan ?? plans[0])?.provider ?? 'our credit bureau partner';
  const isIdiq = providerName === 'IdentityIQ';
  const selectedTerm = plan?.terms?.[card.term as keyof Plan['terms']];
  const legal = PROVIDER_LINKS[providerName] ?? PROVIDER_LINKS.MyFreeScoreNow;

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <Link href="/dashboard/credit" className="text-sm text-blue-600 dark:text-blue-400">← Back to Credit Monitoring</Link>
      <h1 className="text-2xl font-bold text-black dark:text-white mt-3 mb-1">Credit Monitoring Enrollment</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6">
        {providerName === 'our credit bureau partner'
          ? 'Membership is provided and billed by our credit bureau partner. Your information goes directly to them — Settle In Peace never stores your SSN, card number, or member password.'
          : `Membership is provided and billed by our credit bureau partner, ${providerName}. Your information goes directly to them — Settle In Peace never stores your SSN, card number, or member password.`}
      </p>
      <p className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <strong>Partner disclosure:</strong> Settle In Peace earns a commission from {providerName === 'our credit bureau partner' ? 'the provider' : providerName} when you enroll through this page. That commission is why Settle Pro (round 2+ escalation letters, unlimited letter analysis) comes included with an active membership at no extra charge. The membership itself is a separate subscription billed by the provider — you may cancel with them anytime.
      </p>

      <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
        <span className="text-xs text-zinc-500">Brought to you by</span>
        {isIdiq ? (
          <span className="font-bold text-black dark:text-white text-sm">IdentityIQ</span>
        ) : (
          <img src={MFSN.logo} alt="MyFreeScoreNow" className="h-7" />
        )}
        <span className="text-xs text-zinc-400">in partnership with</span>
        <span className="font-bold text-blue-700 dark:text-blue-400 text-sm">Settle In Peace</span>
        {!isIdiq && providerName === 'MyFreeScoreNow' && <span className="ml-auto text-[11px] text-zinc-400">Optimal Path™ Powered By Equifax</span>}
      </div>

      {verificationRequired && <div className="mb-4"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div>}
      {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300">{error}</div>}

      {error && plan?.hostedEnrollUrl && (
        <a
          href={plan.hostedEnrollUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mb-4 block rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/30 p-4 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:border-blue-500"
        >
          Continue enrollment on {providerName} →
          <span className="block text-xs font-normal text-zinc-600 dark:text-zinc-400 mt-1">
            Same membership, billed by our partner — opens their secure enrollment page.
          </span>
        </a>
      )}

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
                  onClick={() => { setPlan(p); setStep(p.hostedOnly ? 'hosted' : 'identity'); }}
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
                  <div className="mt-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50 p-2.5">
                    <div className="text-[10px] font-bold tracking-wide text-zinc-500 uppercase mb-1">Offer Details</div>
                    <div className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">{offerDetails(p, 'monthly')}</div>
                  </div>
                  <div className="text-xs text-zinc-500 mt-2">{billingCopy(m, 'monthly')}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 'hosted' && plan && monthly && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-1">2. Enroll on {providerName}</h2>
          <p className="text-xs text-zinc-500 mb-3">
            Plan: {plan.name} — {billingCopy(monthly, 'monthly', providerName)}
          </p>
          <div className="mb-4 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50 p-3">
            <div className="text-[10px] font-bold tracking-wide text-zinc-500 uppercase mb-1">Offer Details</div>
            <div className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">{offerDetails(plan, 'monthly')}</div>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-4">
            You'll finish enrollment on {providerName}'s secure page — identity verification, final pricing,
            and payment all happen with them directly. Settle In Peace never sees your SSN or card number.
            Once enrolled, return here to confirm — then import your first report into
            your dispute workspace in about a minute.
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => setStep('plans')}
              className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-5 py-3 text-sm font-semibold text-zinc-600 dark:text-zinc-300"
            >
              Back
            </button>
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true); setError(''); setVerificationRequired(false);
                try {
                  const r = await post('hosted-start', { planId: plan.planId });
                  window.open(r.hostedEnrollUrl || plan.hostedEnrollUrl, '_blank', 'noopener');
                  window.location.href = '/dashboard/credit/enrolled';
                } catch (e) {
                  if (isEmailVerificationRequired(e)) {
                    setVerificationRequired(true);
                    setError('');
                  } else {
                    setError(e instanceof Error ? e.message : 'Could not start enrollment');
                  }
                } finally { setBusy(false); }
              }}
              className="flex-1 rounded-xl bg-blue-600 px-6 py-3 text-center font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Continue to {providerName} secure enrollment →
            </button>
          </div>
        </div>
      )}

      {step === 'identity' && plan && monthly && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-1">2. Verify your identity</h2>
          <p className="text-xs text-zinc-500 mb-3">
            Plan: {plan.name} — {billingCopy(monthly, 'monthly')} Federal law requires identity verification for credit report access.
          </p>
          <div className="mb-4 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50 p-3">
            <div className="text-[10px] font-bold tracking-wide text-zinc-500 uppercase mb-1">Offer Details</div>
            <div className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">{offerDetails(plan, 'monthly')}</div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            <input className={inputCls} placeholder="First name *" value={identity.firstName} onChange={setI('firstName')} autoComplete="off" />
            <input className={inputCls} placeholder="Last name *" value={identity.lastName} onChange={setI('lastName')} autoComplete="off" />
            <input className={inputCls} placeholder="Street address *" value={identity.addressLine1} onChange={setI('addressLine1')} autoComplete="off" />
            <input className={inputCls} placeholder="City *" value={identity.city} onChange={setI('city')} autoComplete="off" />
            <input className={inputCls} placeholder="State (2 letters, e.g. CA) *" value={identity.region} onChange={setI('region')} maxLength={2} autoComplete="off" />
            <input className={inputCls} placeholder="ZIP *" value={identity.postalCode} onChange={setI('postalCode')} autoComplete="off" />
            <input
              className={inputCls}
              placeholder="Date of birth MM/DD/YYYY *"
              value={identity.dob}
              inputMode="numeric"
              maxLength={10}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
                let formatted = digits;
                if (digits.length > 4) formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
                else if (digits.length > 2) formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
                setIdentity((prev) => ({ ...prev, dob: formatted }));
              }}
              autoComplete="off"
            />
            <input className={inputCls} placeholder="Mobile number (10 digits) *" value={identity.number} onChange={setI('number')} autoComplete="off" />
            <div className="relative">
              <input className={`${inputCls} pr-10 w-full`} type={showSsn ? 'text' : 'password'} placeholder="SSN (9 digits, no dashes) *" value={identity.ssn} onChange={setI('ssn')} autoComplete="off" />
              <button
                type="button"
                onClick={() => setShowSsn((v) => !v)}
                aria-label={showSsn ? 'Hide SSN' : 'Show SSN'}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                {showSsn ? (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                )}
              </button>
            </div>
            <div className="relative">
              <input className={`${inputCls} pr-10 w-full`} type={showPassword ? 'text' : 'password'} placeholder="Create member password (8+ chars) *" value={identity.password} onChange={setI('password')} autoComplete="new-password" />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
              >
                {showPassword ? (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                )}
              </button>
            </div>
          </div>
          <p className="text-xs text-zinc-500 mb-4">The member password is for your {providerName} account — it is sent directly to them and is never stored by Settle In Peace.</p>
          <label className="flex items-start gap-2 mb-4 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
            <input type="checkbox" checked={consentShare} onChange={(e) => setConsentShare(e.target.checked)} className="mt-0.5 shrink-0" />
            <span>
              I consent to Settle In Peace sharing the information above (including my SSN) with {providerName}
              to create my credit monitoring membership, and I agree to {providerName}&apos;s{' '}
              <a href={legal.terms} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Terms &amp; Conditions</a> and{' '}
              <a href={legal.privacy} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Privacy Policy</a>
              {legal.cancel && legal.refund && (
                <>
                  ,{' '}
                  <a href={legal.cancel} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Cancel Policy</a>, and{' '}
                  <a href={legal.refund} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Refund Policy</a>
                </>
              )}.
              I also agree to Settle In Peace&apos;s{' '}
              <a href="/terms" target="_blank" className="text-blue-600 hover:underline">Terms of Service</a> and{' '}
              <a href="/privacy" target="_blank" className="text-blue-600 hover:underline">Privacy Policy</a>.
              Monitoring does not change my credit score.
            </span>
          </label>
          <button
            onClick={submitIdentity}
            disabled={busy || !consentShare || !identity.firstName || !identity.lastName || identity.ssn.replace(/\D/g, '').length !== 9 || !identity.dob || !identity.number || identity.password.length < 8 || !identity.addressLine1 || !identity.city || identity.region.length !== 2 || !identity.postalCode}
            className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Submitting…' : 'Submit & send verification'}
          </button>
        </div>
      )}

      {step === 'verify' && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-3">{resumed ? 'Continue enrollment' : '3. Verify your identity'}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-2">
            We sent a verification link to your email. Click that link — when you return here,
            this page advances on its own.
          </p>
          <p className="text-xs text-zinc-500 mb-4 flex items-center gap-2">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-zinc-300 border-t-blue-600" />
            Watching for your verification…
          </p>
          <button onClick={confirmVerified} disabled={busy} className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-semibold text-zinc-600 dark:text-zinc-300 disabled:opacity-50">
            {busy ? 'Checking…' : "I've verified — continue now"}
          </button>
        </div>
      )}

      {step === 'payment' && plan && (
        <div>
          <h2 className="font-semibold text-black dark:text-white mb-1">4. Payment</h2>
          <p className="text-xs text-zinc-500 mb-3">
            {plan.name}: {selectedTerm ? <strong>{billingCopy(selectedTerm, card.term)}</strong> : null}
          </p>
          {selectedTerm && (
            <div className="mb-4 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50 p-3">
              <div className="text-[10px] font-bold tracking-wide text-zinc-500 uppercase mb-1">Offer Details</div>
              <div className="text-[11px] leading-snug text-zinc-600 dark:text-zinc-400">{offerDetails(plan, card.term)}</div>
            </div>
          )}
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
              Today you pay ${money(selectedTerm.initialAmount)}. Unless you cancel with {providerName} before
              the {selectedTerm.trialDays}-day trial ends, the recurring charge of ${money(selectedTerm.amount)}
              {TERM_SUFFIX[card.term]} begins automatically.
            </p>
          )}
          <label className="flex items-start gap-2 mb-4 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
            <input type="checkbox" checked={consentRecurring} onChange={(e) => setConsentRecurring(e.target.checked)} className="mt-0.5 shrink-0" />
            <span>
              I authorize {providerName} to charge my card:{' '}
              {selectedTerm ? billingCopy(selectedTerm, card.term, providerName) : 'the membership fee'}.{' '}
              Payments are non-refundable.{legal.cancel && (
                <>
                  {' '}I may cancel anytime per {providerName}&apos;s{' '}
                  <a href={legal.cancel} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Cancel Policy</a>.
                </>
              )}
            </span>
          </label>
          <button
            onClick={submitPayment}
            disabled={busy || !consentRecurring || card.cardNumber.replace(/\D/g, '').length < 13 || card.cvv.length < 3 || !card.billingZip || !card.expiryMonth || !card.expiryYear}
            className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Processing…' : `Start membership — ${selectedTerm ? `$${money(selectedTerm.initialAmount ?? selectedTerm.amount)} today` : ''}`}
          </button>
        </div>
      )}

      {step === 'done' && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-6">
          <h2 className="font-semibold text-emerald-800 dark:text-emerald-200 mb-2">Membership submitted</h2>
          {(isIdiq || plan?.hostedOnly) ? (
            <>
              <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-3">
                Activate your workspace now instead of waiting for the business-day reconciliation:
              </p>
              <ol className="text-sm text-zinc-600 dark:text-zinc-400 list-decimal list-inside space-y-1.5 mb-4">
                <li>Log in to your new member account on the partner site where you completed checkout</li>
                <li>Download your credit report PDF</li>
                <li>Import it here — your accounts land in your dispute workspace in about a minute and your monitoring activates right away</li>
              </ol>
              <div className="flex flex-col gap-2">
                <Link href="/report-import" className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white inline-block text-center">Import my report now</Link>
                <Link href="/dashboard/credit" className="rounded-xl border border-zinc-300 px-6 py-2.5 text-sm font-semibold text-zinc-500 inline-block text-center">Skip for now — go to Credit Monitoring</Link>
              </div>
              <p className="text-xs text-zinc-500 mt-3">
                Prefer to wait? Enrollment verification against our partner report usually completes within one business day either way.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm text-emerald-700 dark:text-emerald-300 mb-4">
                Your credit monitoring membership is being activated. Your first report and ongoing monitoring appear on your dashboard once the bureau partner confirms the account — this usually takes a few minutes. Monitoring status is always visible on your Credit Monitoring page.
              </p>
              <Link href="/dashboard/credit" className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white inline-block">Go to Credit Monitoring</Link>
            </>
          )}
        </div>
      )}

      <div className="mt-10 border-t border-zinc-200 dark:border-zinc-800 pt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500">
        {providerName === 'MyFreeScoreNow' ? (
          <img src={MFSN.logo} alt="MyFreeScoreNow" className="h-5 opacity-70" />
        ) : (
          <span className="text-xs font-semibold text-zinc-400">{providerName}</span>
        )}
        <a href={legal.terms} target="_blank" rel="noopener noreferrer" className="hover:underline">Terms &amp; Conditions</a>
        <a href={legal.privacy} target="_blank" rel="noopener noreferrer" className="hover:underline">Privacy Policy</a>
        {legal.cancel && <a href={legal.cancel} target="_blank" rel="noopener noreferrer" className="hover:underline">Cancel Policy</a>}
        {legal.refund && <a href={legal.refund} target="_blank" rel="noopener noreferrer" className="hover:underline">Refund Policy</a>}
        {providerName === 'MyFreeScoreNow' && <span className="ml-auto text-zinc-400">Optimal Path™ Powered By Equifax</span>}
      </div>
    </div>
  );
}
