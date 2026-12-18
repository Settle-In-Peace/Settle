'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { getAuthenticatedApi } from '../../../lib/api';
import { getStoredUser, isAuthenticated } from '../../../lib/authUtils';
import LoadingSpinner from '../../../components/LoadingSpinner';
import DashboardSidebar from '../../../components/DashboardSidebar';
import { EmailVerificationPrompt } from '../../../components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequired } from '../../../lib/emailVerification';
import { STATUS_META, StatusChip, NegotiationStatus } from '../page';

interface Debt {
  id: string;
  creditor: string;
  balance: number;
  type: string;
  status: string;
  accountLast4?: string;
}

interface SettlementEvent {
  id: string;
  kind: 'offer_made' | 'counter_received' | 'note';
  amount?: number | null;
  percent?: number | null;
  channel?: string | null;
  notes?: string | null;
  eventDate: string;
  createdAt: string;
}

interface NegotiationState {
  negotiation: { id: string; status: NegotiationStatus };
  events: SettlementEvent[];
  allowedTransitions: NegotiationStatus[];
}

interface SettlementLetter {
  id: string;
  variant: 'standard' | 'pay_for_delete';
  structure: 'lump_sum' | 'payment_plan';
  offerPercent: number;
  offerAmount: number;
  recipientLabel?: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

const PATH_ORDER: NegotiationStatus[] = [
  'not_started', 'offer_drafted', 'offer_sent', 'awaiting_response',
  'counter_received', 'agreement_in_writing', 'settled',
];

const TRANSITION_LABELS: Partial<Record<NegotiationStatus, string>> = {
  offer_drafted: 'Draft a new offer',
  offer_sent: 'I mailed my offer',
  awaiting_response: 'Waiting on their response',
  counter_received: 'They sent a counter-offer',
  agreement_in_writing: 'I have the agreement in writing',
  settled: 'Paid — settled in full',
  declined: 'They declined',
  stalled: 'Negotiation stalled',
  not_started: 'Reset tracker',
};

function money(value: number | string) {
  return `$${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function printLetter(body: string) {
  const win = window.open('', '_blank', 'width=800,height=900');
  if (!win) return;
  const escaped = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  win.document.write(`<!doctype html><html><head><title>Settlement offer letter</title>
<style>body{font-family:Georgia,serif;margin:1in;line-height:1.5;font-size:12pt}pre{white-space:pre-wrap;font-family:inherit}@media print{@page{margin:1in}}</style>
</head><body><pre>${escaped}</pre><script>window.onload=function(){window.print()}<\/script></body></html>`);
  win.document.close();
}

export default function SettlementWorkspacePage() {
  const params = useParams<{ debtId: string }>();
  const debtId = params?.debtId;
  const router = useRouter();

  const [debt, setDebt] = useState<Debt | null>(null);
  const [state, setState] = useState<NegotiationState | null>(null);
  const [letters, setLetters] = useState<SettlementLetter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [verifyNeeded, setVerifyNeeded] = useState(false);

  // letter wizard
  const [percent, setPercent] = useState(40);
  const [structure, setStructure] = useState<'lump_sum' | 'payment_plan'>('lump_sum');
  const [variant, setVariant] = useState<'standard' | 'pay_for_delete'>('standard');
  const [months, setMonths] = useState(6);
  const [hardship, setHardship] = useState('');
  const [fullName, setFullName] = useState('');
  const [addr1, setAddr1] = useState('');
  const [addr2, setAddr2] = useState('');
  const [cityStateZip, setCityStateZip] = useState('');
  const [creditorName, setCreditorName] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [generating, setGenerating] = useState(false);

  // letter editing / mailing
  const [selectedLetter, setSelectedLetter] = useState<SettlementLetter | null>(null);
  const [editBody, setEditBody] = useState('');
  const [savingLetter, setSavingLetter] = useState(false);
  const [mailQuote, setMailQuote] = useState<{ totalCents: number; disclosure: string; acceptingOrders?: boolean } | null>(null);
  const [mailBusy, setMailBusy] = useState(false);
  const [mailError, setMailError] = useState('');

  // event form
  const [evKind, setEvKind] = useState<'offer_made' | 'counter_received' | 'note'>('offer_made');
  const [evAmount, setEvAmount] = useState('');
  const [evPercent, setEvPercent] = useState('');
  const [evChannel, setEvChannel] = useState('letter');
  const [evDate, setEvDate] = useState('');
  const [evNotes, setEvNotes] = useState('');
  const [evBusy, setEvBusy] = useState(false);

  const balance = debt ? Number(debt.balance) : 0;
  const offerAmount = useMemo(() => Math.round((balance * percent) / 100 * 100) / 100, [balance, percent]);
  const forgiven = useMemo(() => Math.max(0, Math.round((balance - offerAmount) * 100) / 100), [balance, offerAmount]);
  const monthly = useMemo(() => (months > 0 ? Math.floor((offerAmount / months) * 100) / 100 : 0), [offerAmount, months]);

  function handleActionError(err: unknown) {
    if (isEmailVerificationRequired(err)) {
      setVerifyNeeded(true);
      announceEmailVerificationRequired();
      return;
    }
    setError(err instanceof Error ? err.message : 'Something went wrong');
  }

  async function refreshState() {
    const api = getAuthenticatedApi();
    const [neg, letterList] = await Promise.all([
      api<NegotiationState>(`/settlement/negotiations/${debtId}`, { method: 'GET' }),
      api<SettlementLetter[]>(`/settlement/letters?debtId=${debtId}`, { method: 'GET' }),
    ]);
    setState(neg);
    setLetters(letterList);
    if (selectedLetter) {
      const fresh = letterList.find((l) => l.id === selectedLetter.id);
      if (fresh) {
        setSelectedLetter(fresh);
        setEditBody(fresh.body);
      }
    }
  }

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push('/login');
      return;
    }
    (async () => {
      try {
        const api = getAuthenticatedApi();
        const debtData = await api<Debt>(`/debts/${debtId}`, { method: 'GET' });
        setDebt(debtData);
        setCreditorName(debtData.creditor);
        const user = getStoredUser();
        if (user?.firstName || user?.lastName) {
          setFullName(`${user.firstName || ''} ${user.lastName || ''}`.trim());
        }
        await refreshState();
      } catch {
        setError('Failed to load the settlement workspace');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debtId, router]);

  async function changeStatus(status: NegotiationStatus) {
    try {
      const api = getAuthenticatedApi();
      await api(`/settlement/negotiations/${debtId}`, { method: 'PUT', body: JSON.stringify({ status }) });
      await refreshState();
    } catch (err) {
      handleActionError(err);
    }
  }

  async function generateLetter() {
    if (!fullName.trim() || !addr1.trim() || !cityStateZip.trim()) {
      setError('Fill in your full name and return mailing address — this letter is signed and sent by you.');
      return;
    }
    setGenerating(true);
    setError('');
    setVerifyNeeded(false);
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ letter: SettlementLetter }>('/settlement/letters', {
        method: 'POST',
        body: JSON.stringify({
          debtId,
          identity: {
            fullName: fullName.trim(),
            addressLine1: addr1.trim(),
            addressLine2: addr2.trim() || undefined,
            cityStateZip: cityStateZip.trim(),
          },
          creditorName: creditorName.trim() || undefined,
          recipientAddress: recipientAddress.trim() || undefined,
          offerPercent: percent,
          structure,
          variant,
          paymentPlanMonths: structure === 'payment_plan' ? months : undefined,
          hardshipContext: hardship.trim() || undefined,
        }),
      });
      await refreshState();
      setSelectedLetter(res.letter);
      setEditBody(res.letter.body);
    } catch (err) {
      handleActionError(err);
    } finally {
      setGenerating(false);
    }
  }

  async function saveLetterEdits() {
    if (!selectedLetter) return;
    setSavingLetter(true);
    setVerifyNeeded(false);
    try {
      const api = getAuthenticatedApi();
      const updated = await api<SettlementLetter>(`/settlement/letters/${selectedLetter.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: editBody }),
      });
      setSelectedLetter(updated);
      await refreshState();
    } catch (err) {
      handleActionError(err);
    } finally {
      setSavingLetter(false);
    }
  }

  async function deleteLetter(id: string) {
    try {
      const api = getAuthenticatedApi();
      await api(`/settlement/letters/${id}`, { method: 'DELETE' });
      if (selectedLetter?.id === id) {
        setSelectedLetter(null);
        setEditBody('');
      }
      await refreshState();
    } catch (err) {
      handleActionError(err);
    }
  }

  function mailPayload() {
    if (!selectedLetter) return null;
    const recipientLines = recipientAddress.split(/\n/).map((l) => l.trim()).filter(Boolean);
    if (!creditorName.trim() || recipientLines.length < 2) return null;
    const cityStateZipLine = recipientLines[recipientLines.length - 1];
    const streetLines = recipientLines.slice(0, -1).join('\n');
    return {
      letters: [{
        body: editBody,
        recipientLabel: creditorName.trim(),
        recipient: { company: creditorName.trim(), addressLine1: streetLines, cityStateZip: cityStateZipLine },
      }],
      sender: { name: fullName.trim(), addressLine1: addr2.trim() ? `${addr1.trim()}\n${addr2.trim()}` : addr1.trim(), cityStateZip: cityStateZip.trim() },
      returnPath: `/settlement-toolkit/${debtId}`,
    };
  }

  async function quoteMail() {
    const payload = mailPayload();
    if (!payload) {
      setMailError('Enter the creditor mailing address (street line(s) then city/state/zip on the last line) in the recipient field first.');
      return;
    }
    setMailBusy(true);
    setMailError('');
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ totalCents: number; disclosure: string; acceptingOrders?: boolean }>('/sprint-mail/standalone-quote', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setMailQuote(res);
    } catch (err) {
      if (isEmailVerificationRequired(err)) {
        setVerifyNeeded(true);
        announceEmailVerificationRequired();
      } else {
        setMailError(err instanceof Error ? err.message : 'Could not quote mailing');
      }
    } finally {
      setMailBusy(false);
    }
  }

  async function checkoutMail() {
    const payload = mailPayload();
    if (!payload) return;
    setMailBusy(true);
    setMailError('');
    try {
      const api = getAuthenticatedApi();
      const res = await api<{ url: string }>('/sprint-mail/standalone-checkout', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      window.location.href = res.url;
    } catch (err) {
      if (isEmailVerificationRequired(err)) {
        setVerifyNeeded(true);
        announceEmailVerificationRequired();
      } else {
        setMailError(err instanceof Error ? err.message : 'Checkout failed');
      }
      setMailBusy(false);
    }
  }

  async function addEvent() {
    setEvBusy(true);
    setError('');
    try {
      const api = getAuthenticatedApi();
      await api(`/settlement/negotiations/${debtId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          kind: evKind,
          amount: evAmount ? parseFloat(evAmount) : undefined,
          percent: evPercent ? parseFloat(evPercent) : undefined,
          channel: evChannel || undefined,
          notes: evNotes.trim() || undefined,
          eventDate: evDate || undefined,
        }),
      });
      setEvAmount('');
      setEvPercent('');
      setEvNotes('');
      setEvDate('');
      await refreshState();
    } catch (err) {
      handleActionError(err);
    } finally {
      setEvBusy(false);
    }
  }

  async function deleteEvent(id: string) {
    try {
      const api = getAuthenticatedApi();
      await api(`/settlement/events/${id}`, { method: 'DELETE' });
      await refreshState();
    } catch (err) {
      handleActionError(err);
    }
  }

  if (loading) return <LoadingSpinner />;
  if (!debt) {
    return (
      <div className="p-8 text-center text-zinc-600 dark:text-zinc-400">
        {error || 'Debt not found.'}{' '}
        <Link href="/settlement-toolkit" className="text-blue-600 hover:underline">Back to settlement toolkit</Link>
      </div>
    );
  }

  const currentStatus = state?.negotiation.status || 'not_started';
  const currentPathIndex = PATH_ORDER.indexOf(currentStatus);

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <DashboardSidebar />
        <div className="min-w-0 flex-1 space-y-8">
          <div>
            <Link href="/settlement-toolkit" className="text-sm font-medium text-blue-600 hover:underline">← All settlement workspaces</Link>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-black dark:text-white">{debt.creditor}</h1>
              <StatusChip status={currentStatus} />
              <span className="text-lg font-bold text-red-600 dark:text-red-400">{money(debt.balance)}</span>
            </div>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {debt.type.replace(/_/g, ' ')}{debt.accountLast4 ? ` · account ending in ${debt.accountLast4}` : ''} · you run this negotiation — the software only drafts and tracks
            </p>
          </div>

          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
          {verifyNeeded && <EmailVerificationPrompt onVerified={() => setVerifyNeeded(false)} />}

          {/* Progress timeline */}
          <section className="rounded-xl bg-white p-5 shadow-md dark:bg-zinc-900">
            <h2 className="text-lg font-semibold text-black dark:text-white">Your negotiation progress</h2>
            <div className="mt-4 flex flex-wrap items-center gap-1">
              {PATH_ORDER.map((step, idx) => {
                const reached = currentPathIndex >= idx && currentPathIndex !== -1;
                return (
                  <div key={step} className="flex items-center">
                    {idx > 0 && <div className={`mx-1 h-px w-4 ${reached ? 'bg-blue-500' : 'bg-zinc-300 dark:bg-zinc-700'}`} />}
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      step === currentStatus
                        ? 'bg-blue-600 text-white'
                        : reached
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-500'
                    }`}>
                      {STATUS_META[step].label}
                    </span>
                  </div>
                );
              })}
            </div>
            {(currentStatus === 'declined' || currentStatus === 'stalled') && (
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
                {currentStatus === 'declined'
                  ? 'They declined this offer. That is their right — you can draft a new offer with different terms whenever you are ready.'
                  : 'This negotiation has stalled. You can restart it with a new offer whenever you are ready.'}
              </p>
            )}
            {state && state.allowedTransitions.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {state.allowedTransitions.map((next) => (
                  <button
                    key={next}
                    onClick={() => changeStatus(next)}
                    className="rounded-lg border border-blue-300 px-3 py-1.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950"
                  >
                    {TRANSITION_LABELS[next] || STATUS_META[next]?.label || next} →
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Math helper + education */}
          <section className="rounded-xl bg-white p-5 shadow-md dark:bg-zinc-900">
            <h2 className="text-lg font-semibold text-black dark:text-white">Run the numbers before you offer</h2>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  What percentage of the balance can you offer? — {percent}%
                </label>
                <input
                  type="range" min={5} max={100} step={1} value={percent}
                  onChange={(e) => setPercent(parseInt(e.target.value, 10))}
                  className="mt-2 w-full accent-blue-600"
                />
                <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
                    <p className="text-xs text-zinc-500">You offer</p>
                    <p className="text-lg font-bold text-blue-600 dark:text-blue-400">{money(offerAmount)}</p>
                  </div>
                  <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
                    <p className="text-xs text-zinc-500">Balance</p>
                    <p className="text-lg font-bold text-zinc-700 dark:text-zinc-300">{money(balance)}</p>
                  </div>
                  <div className="rounded-lg bg-zinc-50 p-3 dark:bg-zinc-800">
                    <p className="text-xs text-zinc-500">Would be forgiven</p>
                    <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{money(forgiven)}</p>
                  </div>
                </div>
                {forgiven > 600 && (
                  <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    Heads up: if a creditor forgives more than $600 of a debt, they generally must report it to the IRS
                    on Form 1099-C, and the forgiven amount may count as taxable income. Plan for that possibility —
                    a tax professional can tell you how it applies to you.
                  </p>
                )}
              </div>
              <div className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                <p className="font-semibold text-zinc-800 dark:text-zinc-200">What shapes whether an offer gets accepted — general education, not a prediction about your creditor:</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5">
                  <li><strong>Age of the debt.</strong> Older debts are sometimes sold for pennies on the dollar, which can make a discounted payoff more attractive to the current owner — or the debt may be near the end of the time window to sue, depending on your state.</li>
                  <li><strong>Whether the debt has been sold.</strong> Original creditors and debt buyers think differently. A buyer who paid a fraction of face value still profits at a steep discount; an original creditor may hold out for more.</li>
                  <li><strong>Your hardship.</strong> Documented financial hardship sometimes affects how a collector evaluates an offer — but nothing requires them to accept anything.</li>
                  <li><strong>What you can actually pay.</strong> A lump sum you can genuinely deliver is often more compelling than a promise you cannot keep. Never offer more than you have.</li>
                </ul>
                <p className="mt-3 text-xs text-zinc-500">
                  Every creditor makes its own decisions. Nothing here predicts what yours will do — they can accept,
                  counter, decline, or pursue collection, including legal action.
                </p>
              </div>
            </div>
          </section>

          {/* Letter wizard */}
          <section className="rounded-xl bg-white p-5 shadow-md dark:bg-zinc-900">
            <h2 className="text-lg font-semibold text-black dark:text-white">Draft your settlement offer letter</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Written in your name, in your voice, signed by you. You review it, edit it if you want, print it, and mail it yourself.
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Your full name (signer)</label>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Street address</label>
                    <input value={addr1} onChange={(e) => setAddr1(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Apt/unit (optional)</label>
                    <input value={addr2} onChange={(e) => setAddr2(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">City, State ZIP</label>
                  <input value={cityStateZip} onChange={(e) => setCityStateZip(e.target.value)} placeholder="Rancho Cucamonga, CA 91730" className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Creditor / collector name</label>
                  <input value={creditorName} onChange={(e) => setCreditorName(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Their mailing address (one line per row — needed for certified mail)</label>
                  <textarea value={recipientAddress} onChange={(e) => setRecipientAddress(e.target.value)} rows={3} placeholder={'P.O. Box 12345\nCity, ST 12345'} className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                  <p className="mt-1 text-xs text-zinc-500">Verify this on their website or a recent letter before mailing — collectors rotate lockboxes.</p>
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">How do you want to pay?</label>
                  <div className="mt-1 flex gap-2">
                    <button onClick={() => setStructure('lump_sum')} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${structure === 'lump_sum' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'}`}>
                      Lump sum — {money(offerAmount)} once
                    </button>
                    <button onClick={() => setStructure('payment_plan')} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${structure === 'payment_plan' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'}`}>
                      Payment plan
                    </button>
                  </div>
                  {structure === 'payment_plan' && (
                    <div className="mt-2 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                      <input type="number" min={1} max={60} value={months} onChange={(e) => setMonths(parseInt(e.target.value || '1', 10))} className="w-20 rounded-lg border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                      <span>months of about <strong>{money(monthly)}</strong></span>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Letter type</label>
                  <div className="mt-1 flex gap-2">
                    <button onClick={() => setVariant('standard')} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${variant === 'standard' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'}`}>
                      Settlement offer
                    </button>
                    <button onClick={() => setVariant('pay_for_delete')} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${variant === 'pay_for_delete' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'}`}>
                      Settlement + deletion request
                    </button>
                  </div>
                  {variant === 'pay_for_delete' && (
                    <p className="mt-2 rounded-lg bg-zinc-50 p-2 text-xs leading-relaxed text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      Honest framing: you can <em>ask</em> a furnisher to delete the tradeline as part of settling, but they are
                      <strong> not obligated</strong> to agree — many will not. Whatever they agree to, get it in writing before you pay.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Hardship context (optional, one or two sentences, your own words)</label>
                  <textarea value={hardship} onChange={(e) => setHardship(e.target.value)} rows={2} maxLength={500} placeholder="e.g. I was laid off in March and my household income dropped by half." className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
                </div>
                <button
                  onClick={generateLetter}
                  disabled={generating}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {generating ? 'Drafting…' : `Draft my ${percent}% offer letter`}
                </button>
              </div>
            </div>
          </section>

          {/* Letters list + editor */}
          {letters.length > 0 && (
            <section className="rounded-xl bg-white p-5 shadow-md dark:bg-zinc-900">
              <h2 className="text-lg font-semibold text-black dark:text-white">Your drafted letters</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {letters.map((letter) => (
                  <button
                    key={letter.id}
                    onClick={() => { setSelectedLetter(letter); setEditBody(letter.body); setMailQuote(null); }}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${selectedLetter?.id === letter.id ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300' : 'border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400'}`}
                  >
                    {letter.offerPercent}% {letter.structure === 'lump_sum' ? 'lump sum' : 'plan'}{letter.variant === 'pay_for_delete' ? ' + deletion request' : ''} · {new Date(letter.createdAt).toLocaleDateString()}
                  </button>
                ))}
              </div>

              {selectedLetter && (
                <div className="mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
                      Review and edit freely — this is your letter. Delete the instructions footer before mailing.
                    </p>
                    <div className="flex gap-2">
                      <button onClick={saveLetterEdits} disabled={savingLetter} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
                        {savingLetter ? 'Saving…' : 'Save edits'}
                      </button>
                      <button onClick={() => printLetter(editBody)} className="rounded-lg border border-blue-300 px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950">
                        Print &amp; mail it myself — free
                      </button>
                      <button onClick={() => deleteLetter(selectedLetter.id)} className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950">
                        Delete
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    rows={26}
                    className="mt-3 w-full rounded-lg border border-zinc-300 p-4 font-mono text-sm leading-relaxed dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                  />

                  {/* Sprint Mail */}
                  <div className="mt-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                    <h3 className="text-sm font-bold text-zinc-800 dark:text-zinc-200">Or have Sprint Mail print and send it by USPS Certified Mail</h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                      Sprint Mail is a printing and mailing service only — paying for postage changes nothing about your outcome.
                      Printing yourself at home and mailing from any post office is always free.
                    </p>
                    {mailError && <p className="mt-2 text-xs text-red-600">{mailError}</p>}
                    {mailQuote ? (
                      <div className="mt-3 space-y-2">
                        <p className="text-sm text-zinc-700 dark:text-zinc-300">
                          Total: <strong>{money(mailQuote.totalCents / 100)}</strong> — printed, folded, certified-mailed with tracking.
                        </p>
                        <p className="text-xs italic text-zinc-500">{mailQuote.disclosure}</p>
                        <div className="flex gap-2">
                          <button onClick={checkoutMail} disabled={mailBusy || mailQuote.acceptingOrders === false} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                            {mailBusy ? 'Starting checkout…' : 'Send it certified — checkout'}
                          </button>
                          <button onClick={() => setMailQuote(null)} className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">Cancel</button>
                        </div>
                        {mailQuote.acceptingOrders === false && (
                          <p className="text-xs text-amber-600">Mailing service is not taking orders yet — self-printing remains free.</p>
                        )}
                      </div>
                    ) : (
                      <button onClick={quoteMail} disabled={mailBusy} className="mt-3 rounded-lg border border-blue-300 px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300 dark:hover:bg-blue-950">
                        {mailBusy ? 'Quoting…' : 'Get certified-mail price'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Event log */}
          <section className="rounded-xl bg-white p-5 shadow-md dark:bg-zinc-900">
            <h2 className="text-lg font-semibold text-black dark:text-white">Negotiation log</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Record every offer you make and every response you receive — amounts, dates, and how you communicated.
              If a dispute arises later, this paper trail is gold.
            </p>
            <div className="mt-4 grid gap-2 rounded-lg bg-zinc-50 p-4 dark:bg-zinc-800/60 md:grid-cols-6">
              <select value={evKind} onChange={(e) => setEvKind(e.target.value as typeof evKind)} className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white">
                <option value="offer_made">I made an offer</option>
                <option value="counter_received">They countered</option>
                <option value="note">Note</option>
              </select>
              <input value={evAmount} onChange={(e) => setEvAmount(e.target.value)} placeholder="Amount $" type="number" min="0" step="0.01" className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
              <input value={evPercent} onChange={(e) => setEvPercent(e.target.value)} placeholder="% of balance" type="number" min="1" max="100" className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
              <select value={evChannel} onChange={(e) => setEvChannel(e.target.value)} className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white">
                <option value="letter">Letter</option>
                <option value="certified_mail">Certified mail</option>
                <option value="phone">Phone</option>
                <option value="email">Email</option>
                <option value="portal">Online portal</option>
              </select>
              <input value={evDate} onChange={(e) => setEvDate(e.target.value)} type="date" className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white" />
              <button onClick={addEvent} disabled={evBusy} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                {evBusy ? 'Adding…' : 'Add entry'}
              </button>
              <textarea value={evNotes} onChange={(e) => setEvNotes(e.target.value)} rows={2} placeholder="Notes — who you spoke with, reference numbers, what was said" className="rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-white md:col-span-6" />
            </div>

            <div className="mt-4 space-y-2">
              {state?.events.length === 0 && (
                <p className="text-sm text-zinc-500">No entries yet — log your first offer once you mail it.</p>
              )}
              {state?.events.map((ev) => (
                <div key={ev.id} className="flex items-start justify-between gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                  <div className="text-sm">
                    <span className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                      ev.kind === 'offer_made' ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                      : ev.kind === 'counter_received' ? 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                    }`}>
                      {ev.kind === 'offer_made' ? 'Your offer' : ev.kind === 'counter_received' ? 'Their counter' : 'Note'}
                    </span>
                    <span className="text-zinc-500">{ev.eventDate}</span>
                    {ev.amount != null && <span className="ml-2 font-semibold text-zinc-800 dark:text-zinc-200">{money(ev.amount)}</span>}
                    {ev.percent != null && <span className="ml-1 text-zinc-500">({Number(ev.percent)}%)</span>}
                    {ev.channel && <span className="ml-2 text-zinc-500">via {ev.channel.replace(/_/g, ' ')}</span>}
                    {ev.notes && <p className="mt-1 text-zinc-600 dark:text-zinc-400">{ev.notes}</p>}
                  </div>
                  <button onClick={() => deleteEvent(ev.id)} className="text-xs font-medium text-red-500 hover:underline">Delete</button>
                </div>
              ))}
            </div>
          </section>

          <p className="text-xs leading-relaxed text-zinc-500">
            This workspace is educational software. It does not negotiate with anyone, contact your creditors, or act
            on your behalf, and no outcome is promised or implied. Settlement is your own negotiation — creditors may
            accept, counter, decline, or pursue collection. Fees on this platform (like optional certified mailing) are
            for printing and postage only and are never tied to whether a settlement succeeds.
          </p>
        </div>
      </div>
    </div>
  );
}
