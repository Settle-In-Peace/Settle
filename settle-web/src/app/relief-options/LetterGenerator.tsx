'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { getToken } from '@/lib/auth';
import { EmailVerificationPrompt } from '@/components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequiredPayload } from '@/lib/emailVerification';

const LETTER_TYPES = [
  { key: 'debt-validation', label: 'Debt validation demand (FDCPA §809)' },
  { key: 'cease-communication', label: 'Cease-communication (FDCPA §805(c))' },
  { key: 'hardship-request', label: 'Hardship assistance request' },
  { key: 'cfpb-complaint', label: 'CFPB complaint packet (regulator escalation)' },
] as const;

export default function LetterGenerator() {
  const [token, setToken] = useState<string | null>(null);
  const [type, setType] = useState<(typeof LETTER_TYPES)[number]['key']>('debt-validation');
  const [form, setForm] = useState({
    senderName: '',
    senderAddress: '',
    senderCityStateZip: '',
    creditorName: '',
    collectorName: '',
    accountRef: '',
    amountReferenced: '',
    issueSummary: '',
    desiredResolution: '',
    productCategory: '',
  });
  const [result, setResult] = useState<{ type: string; subject: string; body: string; instructions: string[] } | null>(null);
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(getToken());
    const hash = window.location.hash;
    if (hash === '#letter-generator') {
      const params = new URLSearchParams(window.location.search);
      const pre = params.get('letter') || document.querySelector('[data-letter]')?.getAttribute('data-letter');
      if (pre && LETTER_TYPES.some((t) => t.key === pre)) setType(pre as typeof type);
    }
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function generate() {
    setBusy(true);
    setError('');
    setVerificationRequired(false);
    setResult(null);
    try {
      const api = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';
      const res = await fetch(`${api}/relief-paths/letters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type, ...form }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (isEmailVerificationRequiredPayload(err)) {
          announceEmailVerificationRequired();
          setVerificationRequired(true);
          return;
        }
        throw new Error(err.message || `Request failed (${res.status})`);
      }
      setResult(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="text-center py-6">
        <p className="text-zinc-600 dark:text-zinc-400 mb-4">
          Letters are generated inside your account session — sign in first.
        </p>
        <Link
          href="/login?next=/relief-options"
          className="inline-block rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          Sign in to generate letters
        </Link>
      </div>
    );
  }

  const inputCls =
    'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-black dark:text-white placeholder-zinc-400';

  return (
    <div>
      <div className="mb-4">
        <label className="block text-sm font-semibold text-black dark:text-white mb-1">Letter type</label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as typeof type)}
          className={inputCls}
        >
          {LETTER_TYPES.map((t) => (
            <option key={t.key} value={t.key}>{t.label}</option>
          ))}
        </select>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <input className={inputCls} placeholder="Your full name *" value={form.senderName} onChange={set('senderName')} />
        <input className={inputCls} placeholder="Creditor or company name *" value={form.creditorName} onChange={set('creditorName')} />
        <input className={inputCls} placeholder="Street address *" value={form.senderAddress} onChange={set('senderAddress')} />
        <input className={inputCls} placeholder="City, State ZIP *" value={form.senderCityStateZip} onChange={set('senderCityStateZip')} />
        {type !== 'hardship-request' && (
          <input className={inputCls} placeholder="Collection agency name (if different)" value={form.collectorName} onChange={set('collectorName')} />
        )}
        <input className={inputCls} placeholder="Account last-4 only (e.g. 8100)" value={form.accountRef} onChange={set('accountRef')} maxLength={4} />
        {type === 'debt-validation' && (
          <input className={inputCls} placeholder="Amount they claim (optional)" value={form.amountReferenced} onChange={set('amountReferenced')} />
        )}
        {type === 'cfpb-complaint' && (
          <>
            <select className={inputCls} value={form.productCategory} onChange={set('productCategory')}>
              <option value="">What is the complaint about? *</option>
              <option value="debt collection">Debt collection</option>
              <option value="credit reporting">Credit reporting / credit repair</option>
              <option value="credit card">Credit card</option>
              <option value="auto loan">Auto loan or lease</option>
              <option value="mortgage">Mortgage</option>
              <option value="checking or savings account">Bank account</option>
              <option value="money transfer or virtual currency">Money transfer / virtual currency</option>
            </select>
            <input className={inputCls} placeholder="Resolution you want (e.g. stop collection, fix my report)" value={form.desiredResolution} onChange={set('desiredResolution')} />
            <textarea
              className={`${inputCls} sm:col-span-2`}
              rows={4}
              placeholder="What happened, in your own words — facts only: dates, what they did, what you did. The builder turns this into a complaint narrative. *"
              value={form.issueSummary}
              onChange={set('issueSummary')}
            />
          </>
        )}
      </div>

      {type === 'cfpb-complaint' && (
        <div className="mb-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3 text-sm text-blue-900 dark:text-blue-100">
          You file the finished complaint yourself at{' '}
          <a href="https://www.consumerfinance.gov/complaint/" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            consumerfinance.gov/complaint
          </a>
          . Settle In Peace does not submit it for you.
        </div>
      )}

      <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
        Never enter a full account number — the last 4 digits are all the document needs.
      </p>

      <button
        onClick={generate}
        disabled={busy || !form.senderName || !form.creditorName || !form.senderAddress || !form.senderCityStateZip || (type === 'cfpb-complaint' && (!form.issueSummary.trim() || !form.productCategory))}
        className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {busy ? 'Generating…' : type === 'cfpb-complaint' ? 'Build complaint packet' : 'Generate letter'}
      </button>

      {verificationRequired && <div className="mt-4"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div>}
      {error && <p className="mt-4 text-red-600 dark:text-red-400 text-sm">{error}</p>}

      {result && (
        <div className="mt-6">
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-black dark:text-white">{result.subject}</h3>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(result.body);
                }}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-blue-500"
              >
                Copy
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-serif text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed max-h-96 overflow-y-auto">
              {result.body}
            </pre>
          </div>
          <div className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-4 text-sm text-amber-800 dark:text-amber-200">
            <div className="font-semibold mb-1">{result.type === 'cfpb-complaint' ? 'Before you file:' : 'Before you send:'}</div>
            {result.instructions.map((i, idx) => <div key={idx}>• {i}</div>)}
          </div>

          <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-5">
            <h4 className="font-semibold text-emerald-900 dark:text-emerald-100">The letter is step one. What happens next is on your credit report.</h4>
            <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">
              Whether the collector validates, deletes, or goes quiet — the proof shows up in your credit file over the next 30–45 days.
              Credit monitoring watches it for you through our credit bureau partner MyFreeScoreNow: plans from $29.90/mo, billed by them until you cancel. The exact plan and price are shown before enrollment.
            </p>
            <a
              href="/dashboard/credit"
              className="mt-3 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
            >
              Watch what happens to my report →
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
