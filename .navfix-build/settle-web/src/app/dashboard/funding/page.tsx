'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { API_URL, getValidAccessToken } from '@/lib/api';

type FundingStatus = {
  vip: boolean;
  scoreThreshold: number;
  score: number | null;
  scoreSource: 'credit_monitoring' | 'report_import' | null;
  scoreAsOf: string | null;
  scoreBasis: string | null;
  intakeCompleted: boolean;
  attested: boolean;
  eligible: boolean;
  missing: string[];
  intake?: Intake | null;
  disclosure: string;
  disclosureVersion: string;
};

type Intake = {
  legalBusinessName: string;
  ein: string;
  entityType: string;
  state: string;
  monthsInBusiness: number;
  monthlyRevenueRange: string;
  industry: string;
  hasBusinessBankAccount: boolean;
  businessAddressType: 'business' | 'residential' | 'mixed';
  amountSought: number;
  useOfFunds: string;
  existingBusinessCreditLines?: string | null;
  businessPurposeAttestedAt?: string | null;
};

type Match = {
  id: string;
  name: string;
  productTypes: string[];
  minCreditScore?: number | null;
  minTimeInBusinessMonths?: number | null;
  minMonthlyRevenue?: number | null;
  fitNotes: string[];
  handoffReady: boolean;
};

type MatchResponse = {
  matches: Match[];
  emptyCatalog: boolean;
  score: number;
  scoreThreshold: number;
  approvalNote: string;
};

const emptyForm = {
  legalBusinessName: '',
  ein: '',
  entityType: 'llc',
  state: '',
  monthsInBusiness: '',
  monthlyRevenueRange: 'under_5k',
  industry: 'professional_services',
  hasBusinessBankAccount: false,
  businessAddressType: 'business' as 'business' | 'residential' | 'mixed',
  amountSought: '',
  useOfFunds: '',
  existingBusinessCreditLines: '',
  businessPurposeAttestation: false,
};

type FormState = Omit<typeof emptyForm, 'businessAddressType'> & { businessAddressType: 'business' | 'residential' | 'mixed' };

const INDUSTRIES = [
  ['professional_services', 'Professional services'],
  ['construction_trades', 'Construction / trades'],
  ['retail_ecommerce', 'Retail / e-commerce'],
  ['restaurant_hospitality', 'Restaurant / hospitality'],
  ['transportation_logistics', 'Transportation / logistics'],
  ['health_wellness', 'Health / wellness'],
  ['real_estate_services', 'Real estate services'],
  ['automotive', 'Automotive'],
  ['manufacturing', 'Manufacturing'],
  ['other', 'Other'],
];

const inputCls = 'w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20';
const labelCls = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400';

function productLabel(value: string) {
  return value.replace(/_/g, ' ');
}

function scoreSourceLabel(source: FundingStatus['scoreSource']) {
  if (source === 'credit_monitoring') return 'credit monitoring';
  if (source === 'report_import') return 'imported report';
  return 'no score source';
}

export default function FundingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<FundingStatus | null>(null);
  const [matches, setMatches] = useState<MatchResponse | null>(null);
  const [matchesError, setMatchesError] = useState('');
  const [pageError, setPageError] = useState('');
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [handoffLender, setHandoffLender] = useState<Match | null>(null);
  const [handoffBusy, setHandoffBusy] = useState('');
  const [handoffError, setHandoffError] = useState('');

  const headers = useCallback(async () => {
    const token = await getValidAccessToken();
    if (!token) throw new Error('not-authenticated');
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }, []);

  const loadStatus = useCallback(async () => {
    const h = await headers();
    const res = await fetch(`${API_URL}/funding/status`, { headers: h });
    if (res.status === 401) {
      router.push('/login');
      return null;
    }
    if (!res.ok) throw new Error(`Could not load funding status (HTTP ${res.status})`);
    const next = await res.json() as FundingStatus;
    setStatus(next);
    return next;
  }, [headers, router]);

  const loadMatches = useCallback(async () => {
    setMatchesError('');
    try {
      const h = await headers();
      const res = await fetch(`${API_URL}/funding/matches`, { headers: h }).catch(() => null);
      if (!res?.ok) {
        const body = await res?.json().catch(() => ({}));
        throw new Error(body.message || 'Matches are temporarily unavailable.');
      }
      setMatches(await res.json());
    } catch (err) {
      setMatchesError(err instanceof Error ? err.message : 'Matches are temporarily unavailable.');
    }
  }, [headers]);

  useEffect(() => {
    (async () => {
      try {
        const next = await loadStatus();
        if (next?.intake) {
          const i = next.intake;
          setForm({
            legalBusinessName: i.legalBusinessName || '',
            ein: i.ein || '',
            entityType: i.entityType || 'llc',
            state: i.state || '',
            monthsInBusiness: String(i.monthsInBusiness ?? ''),
            monthlyRevenueRange: i.monthlyRevenueRange || 'under_5k',
            industry: i.industry || 'professional_services',
            hasBusinessBankAccount: i.hasBusinessBankAccount === true,
            businessAddressType: i.businessAddressType || 'business',
            amountSought: String(i.amountSought ?? ''),
            useOfFunds: i.useOfFunds || '',
            existingBusinessCreditLines: i.existingBusinessCreditLines || '',
            businessPurposeAttestation: false,
          });
        }
        if (next?.eligible) await loadMatches();
      } catch (err) {
        if ((err as Error).message === 'not-authenticated') router.push('/login');
        else setPageError(err instanceof Error ? err.message : 'Could not load business funding.');
      } finally {
        setLoading(false);
      }
    })();
  }, [loadMatches, loadStatus, router]);

  const progressPct = useMemo(() => {
    if (!status) return 0;
    if (status.score == null) return 0;
    return Math.max(0, Math.min(100, Math.round((status.score / status.scoreThreshold) * 100)));
  }, [status]);

  const setField = (name: keyof FormState, value: string | boolean) => {
    setForm((f) => ({ ...f, [name]: value }));
  };

  const saveIntake = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setSaveMessage('');
    setPageError('');
    try {
      const h = await headers();
      const payload = {
        ...form,
        state: form.state.toUpperCase(),
        monthsInBusiness: Number(form.monthsInBusiness),
        amountSought: Number(form.amountSought),
      };
      const res = await fetch(`${API_URL}/funding/intake`, {
        method: 'PUT',
        headers: h,
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(Array.isArray(body.message) ? body.message.join(', ') : body.message || 'Could not save the business intake');
      setSaveMessage('Business intake saved. Your business-purpose attestation has been recorded.');
      setEditing(false);
      const next = await loadStatus();
      if (next?.eligible) await loadMatches();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Could not save the business intake');
    } finally {
      setSaving(false);
    }
  };

  const beginHandoff = (match: Match) => {
    setHandoffError('');
    setHandoffLender(match);
  };

  const acknowledgeAndContinue = async () => {
    if (!handoffLender) return;
    setHandoffBusy(handoffLender.id);
    setHandoffError('');
    const outbound = window.open('', '_blank');
    if (outbound) outbound.opener = null;
    try {
      const h = await headers();
      const ackRes = await fetch(`${API_URL}/funding/lenders/${handoffLender.id}/disclosure-acknowledgment`, {
        method: 'POST',
        headers: h,
        body: '{}',
      });
      if (!ackRes.ok) {
        const body = await ackRes.json().catch(() => ({}));
        throw new Error(body.message || 'Could not record the disclosure acknowledgment');
      }
      const clickRes = await fetch(`${API_URL}/funding/lenders/${handoffLender.id}/click`, {
        method: 'POST',
        headers: h,
        body: '{}',
      });
      const body = await clickRes.json().catch(() => ({}));
      if (!clickRes.ok) throw new Error(body.message || 'This lender handoff is not available yet');
      if (outbound) outbound.location.href = body.url;
      else window.open(body.url, '_blank', 'noopener,noreferrer');
      setHandoffLender(null);
    } catch (err) {
      outbound?.close();
      setHandoffError(err instanceof Error ? err.message : 'Could not continue to the lender');
    } finally {
      setHandoffBusy('');
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-5xl p-6 text-sm text-slate-300">Loading business funding…</div>;
  }

  const intakeFormVisible = status?.vip && (!status.intakeCompleted || editing);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <section className="overflow-hidden rounded-2xl border border-blue-500/20 bg-[radial-gradient(circle_at_top_left,#1d4ed8_0,#0f172a_45%,#020617_100%)] p-6 text-white shadow-xl sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-200">VIP business funding</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-black tracking-tight sm:text-4xl">Business funding matches built on real criteria — not promises.</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-blue-100 sm:text-base">
          We compare your business intake and latest available credit-score evidence against the published minimums of vetted lending partners.
          Approval is always the lender&apos;s decision.
        </p>
      </section>

      {pageError && <div className="mt-5 rounded-xl border border-red-500/30 bg-red-950/40 p-4 text-sm text-red-200">{pageError}</div>}
      {saveMessage && <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-4 text-sm text-emerald-200">{saveMessage}</div>}

      {!status?.vip ? (
        <section className="mt-6 grid gap-5 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-lg">
            <h2 className="text-2xl font-bold">A funding path for businesses that are ready for it.</h2>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              Business funding match is a VIP feature for members who have rebuilt their credit profile and completed a business-purpose intake.
              The goal is simple: introduce fundable businesses to vetted financing partners without fake urgency, advance fees, or approval language.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                ['Credit progress that matters', 'The unlock threshold is tied to real credit-report or monitoring evidence.'],
                ['Business-only intake', 'Every applicant attests that funds are for business purposes only.'],
                ['Honest matching', 'You see criteria fit notes. You never see false approval certainty here.'],
              ].map(([title, body]) => (
                <div key={title} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <p className="font-bold text-white">{title}</p>
                  <p className="mt-2 text-xs leading-5 text-slate-400">{body}</p>
                </div>
              ))}
            </div>
            <p className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm leading-6 text-amber-100">
              VIP membership never purchases approval and does not mean a lender will approve an application. Approval is the lender&apos;s decision.
            </p>
          </div>
          <div className="rounded-2xl border border-blue-500/20 bg-gradient-to-b from-blue-950 to-slate-950 p-6 text-white shadow-lg">
            <h3 className="text-lg font-bold">How access unlocks</h3>
            <ol className="mt-4 space-y-4 text-sm text-blue-100">
              <li><span className="font-bold text-white">1.</span> Build your credit evidence through monitoring or an imported report.</li>
              <li><span className="font-bold text-white">2.</span> Complete the business intake and business-purpose attestation.</li>
              <li><span className="font-bold text-white">3.</span> Review criteria-based matches and decide whether any lender is worth your time.</li>
            </ol>
            <Link href="/dashboard/credit" className="mt-6 inline-flex rounded-lg bg-blue-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-400">
              Review credit monitoring
            </Link>
          </div>
        </section>
      ) : null}

      {status?.vip && !status.eligible && !intakeFormVisible ? (
        <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">Your funding-match unlock progress</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                You have VIP access. The match workspace unlocks when every requirement below is satisfied.
              </p>
            </div>
            <button onClick={() => setEditing(true)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800">
              Edit business intake
            </button>
          </div>

          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Credit score evidence</p>
                  <p className="mt-1 text-3xl font-black text-white">{status.score ?? '—'}</p>
                </div>
                <p className="text-sm text-slate-400">threshold <span className="font-bold text-white">{status.scoreThreshold}</span></p>
              </div>
              <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-800">
                <div className={`h-full rounded-full ${status.score != null && status.score >= status.scoreThreshold ? 'bg-emerald-400' : 'bg-blue-500'}`} style={{ width: `${progressPct}%` }} />
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-400">
                {status.score == null
                  ? 'No usable score was found in credit monitoring or imported-report data yet. Import a score-bearing report or complete monitoring so progress can be measured honestly.'
                  : `${status.scoreBasis || 'Latest available score'} · source: ${scoreSourceLabel(status.scoreSource)}${status.scoreAsOf ? ` · ${new Date(status.scoreAsOf).toLocaleDateString()}` : ''}`}
              </p>
              {status.score == null && (
                <Link href="/report-import" className="mt-3 inline-flex rounded-lg bg-blue-500 px-3 py-2 text-xs font-bold text-white hover:bg-blue-400">Import a credit report</Link>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Checklist</p>
              <div className="mt-4 space-y-3 text-sm">
                {[
                  ['VIP membership', status.vip],
                  [`Credit score at or above ${status.scoreThreshold}`, status.score != null && status.score >= status.scoreThreshold],
                  ['Business intake completed', status.intakeCompleted],
                  ['Business-purpose attestation recorded', status.attested],
                ].map(([label, ok]) => (
                  <div key={String(label)} className="flex items-center gap-3">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-black ${ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-500'}`}>{ok ? '✓' : '—'}</span>
                    <span className={ok ? 'text-slate-200' : 'text-slate-500'}>{label}</span>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-xs leading-5 text-slate-500">
                Meeting unlock criteria opens matching; it does not mean a lender will approve an application. Approval is the lender&apos;s decision.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {intakeFormVisible ? (
        <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold">Business intake</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                This information is used only for business financing matching. The attestation is required because this program is never for consumer-purpose credit.
              </p>
            </div>
            {status.intakeCompleted && (
              <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800">Cancel edit</button>
            )}
          </div>

          <form onSubmit={saveIntake} className="mt-6 grid gap-4 md:grid-cols-2">
            <label><span className={labelCls}>Legal business name</span><input required className={inputCls} value={form.legalBusinessName} onChange={(e) => setField('legalBusinessName', e.target.value)} /></label>
            <label><span className={labelCls}>EIN</span><input required pattern="\d{2}-?\d{7}" placeholder="12-3456789" className={inputCls} value={form.ein} onChange={(e) => setField('ein', e.target.value)} /></label>
            <label><span className={labelCls}>Entity type</span><select className={inputCls} value={form.entityType} onChange={(e) => setField('entityType', e.target.value)}><option value="llc">LLC</option><option value="corporation">Corporation</option><option value="s_corp">S corporation</option><option value="sole_proprietorship">Sole proprietorship</option><option value="partnership">Partnership</option><option value="nonprofit">Nonprofit</option></select></label>
            <label><span className={labelCls}>State</span><input required maxLength={2} placeholder="FL" className={inputCls} value={form.state} onChange={(e) => setField('state', e.target.value.toUpperCase())} /></label>
            <label><span className={labelCls}>Months in business</span><input required type="number" min="0" max="1200" className={inputCls} value={form.monthsInBusiness} onChange={(e) => setField('monthsInBusiness', e.target.value)} /></label>
            <label><span className={labelCls}>Monthly revenue range</span><select className={inputCls} value={form.monthlyRevenueRange} onChange={(e) => setField('monthlyRevenueRange', e.target.value)}><option value="under_5k">Under $5,000</option><option value="5k_10k">$5,000–$10,000</option><option value="10k_25k">$10,000–$25,000</option><option value="25k_50k">$25,000–$50,000</option><option value="50k_100k">$50,000–$100,000</option><option value="100k_plus">$100,000+</option></select></label>
            <label><span className={labelCls}>Industry</span><select className={inputCls} value={form.industry} onChange={(e) => setField('industry', e.target.value)}>{INDUSTRIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label><span className={labelCls}>Business bank account?</span><select className={inputCls} value={form.hasBusinessBankAccount ? 'yes' : 'no'} onChange={(e) => setField('hasBusinessBankAccount', e.target.value === 'yes')}><option value="no">No</option><option value="yes">Yes</option></select></label>
            <label><span className={labelCls}>Business address type</span><select className={inputCls} value={form.businessAddressType} onChange={(e) => setField('businessAddressType', e.target.value)}><option value="business">Business/commercial address</option><option value="residential">Residential address</option><option value="mixed">Mixed-use or both</option></select></label>
            <label><span className={labelCls}>Amount sought (USD)</span><input required type="number" min="1000" max="10000000" className={inputCls} value={form.amountSought} onChange={(e) => setField('amountSought', e.target.value)} /></label>
            <label className="md:col-span-2"><span className={labelCls}>Use of funds</span><textarea required rows={3} maxLength={1000} className={inputCls} value={form.useOfFunds} onChange={(e) => setField('useOfFunds', e.target.value)} placeholder="Inventory, equipment, payroll, marketing, another business purpose…" /></label>
            <label className="md:col-span-2"><span className={labelCls}>Existing business credit lines (optional)</span><textarea rows={2} maxLength={1000} className={inputCls} value={form.existingBusinessCreditLines} onChange={(e) => setField('existingBusinessCreditLines', e.target.value)} /></label>

            <label className="md:col-span-2 flex cursor-pointer items-start gap-3 rounded-xl border border-blue-500/20 bg-blue-500/10 p-4">
              <input required type="checkbox" checked={form.businessPurposeAttestation} onChange={(e) => setField('businessPurposeAttestation', e.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-950 text-blue-500" />
              <span className="text-sm leading-6 text-blue-100">
                <strong>I attest that the funds are for business purposes only.</strong>
                {status.intake?.businessPurposeAttestedAt ? ` First attestation recorded ${new Date(status.intake.businessPurposeAttestedAt).toLocaleString()}.` : ' The timestamp of this attestation will be recorded.'}
              </span>
            </label>

            <div className="md:col-span-2 flex flex-wrap items-center gap-3">
              <button disabled={saving} className="rounded-lg bg-blue-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-400 disabled:opacity-60">
                {saving ? 'Saving…' : status.intakeCompleted ? 'Save business intake' : 'Complete business intake'}
              </button>
              <p className="text-xs text-slate-500">One intake per member; you can edit it when business details change.</p>
            </div>
          </form>
        </section>
      ) : null}

      {status?.vip && status.eligible ? (
        <section className="mt-6 rounded-2xl border border-slate-800 bg-slate-950 p-6 text-slate-100 shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold">Your business funding matches</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
                Matched means the lender&apos;s stated criteria fit the information available to us. Approval is the lender&apos;s decision.
              </p>
            </div>
            <button onClick={() => setEditing(true)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800">Edit intake</button>
          </div>

          {matchesError && <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-950/30 p-4 text-sm text-amber-200">{matchesError}</div>}

          {matches?.emptyCatalog ? (
            <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6 text-center">
              <p className="text-lg font-bold text-white">No lending partners are active yet.</p>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-400">
                We are vetting lender relationships before showing application links. Nothing is presented here until a partner is reviewed and activated.
              </p>
            </div>
          ) : null}

          {matches && !matches.emptyCatalog && matches.matches.length === 0 ? (
            <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/70 p-6">
              <p className="font-bold text-white">No current catalog criteria match your profile.</p>
              <p className="mt-2 text-sm leading-6 text-slate-400">That can change as lenders are added or as your business and credit evidence change. Matching is not a decline — only a lender can decide an application.</p>
            </div>
          ) : null}

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {matches?.matches.map((match) => (
              <article key={match.id} className="rounded-xl border border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-white">{match.name}</h3>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-blue-300">{match.productTypes.map(productLabel).join(' · ')}</p>
                  </div>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">criteria fit</span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-slate-900 p-2"><p className="text-slate-500">score min</p><p className="font-bold text-white">{match.minCreditScore ?? '—'}</p></div>
                  <div className="rounded-lg bg-slate-900 p-2"><p className="text-slate-500">time min</p><p className="font-bold text-white">{match.minTimeInBusinessMonths != null ? `${match.minTimeInBusinessMonths} mo` : '—'}</p></div>
                  <div className="rounded-lg bg-slate-900 p-2"><p className="text-slate-500">revenue min</p><p className="font-bold text-white">{match.minMonthlyRevenue != null ? `$${match.minMonthlyRevenue.toLocaleString()}` : '—'}</p></div>
                </div>
                <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-300">
                  {match.fitNotes.map((note) => <li key={note} className="flex gap-2"><span className="text-emerald-400">•</span><span>{note}</span></li>)}
                </ul>
                <div className="mt-5 border-t border-slate-800 pt-4">
                  <p className="mb-3 text-xs font-semibold text-slate-400">Approval is the lender&apos;s decision.</p>
                  <button
                    disabled={!match.handoffReady || handoffBusy === match.id}
                    onClick={() => beginHandoff(match)}
                    className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    {match.handoffReady ? 'Review disclosure and continue' : 'Application link pending'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {handoffLender ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-6 text-slate-100 shadow-2xl">
            <h3 className="text-xl font-bold">Before you continue to {handoffLender.name}</h3>
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-7 text-amber-100">
              {status?.disclosure}
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              You are leaving Settle In Peace for the lender&apos;s application flow. Approval is the lender&apos;s decision.
            </p>
            {handoffError && <p className="mt-3 rounded-lg bg-red-950/60 p-3 text-sm text-red-200">{handoffError}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button onClick={() => setHandoffLender(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold text-slate-300 hover:bg-slate-800">Cancel</button>
              <button
                onClick={acknowledgeAndContinue}
                disabled={handoffBusy === handoffLender.id}
                className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-bold text-white hover:bg-blue-400 disabled:opacity-60"
              >
                {handoffBusy === handoffLender.id ? 'Opening…' : 'I understand — continue'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
