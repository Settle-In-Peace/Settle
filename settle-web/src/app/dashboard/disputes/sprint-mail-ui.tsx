'use client';

import { useEffect, useState } from 'react';
import { getAuthenticatedApi } from '../../../lib/api';
import ConsumerAcknowledgment, { fetchAcknowledgmentStatus } from '../../../components/ConsumerAcknowledgment';
import { EmailVerificationPrompt } from '../../../components/EmailVerification';
import { announceEmailVerificationRequired, isEmailVerificationRequired } from '../../../lib/emailVerification';

export interface SprintMailQuoteLetter {
  letterId: string;
  letterType: string;
  bureau?: string;
  recipientLabel?: string;
  mailable: boolean;
  needsRecipientAddress?: boolean;
  reason?: string;
}

export interface SprintMailQuote {
  roundId: string;
  roundNumber: number;
  environment: 'test' | 'live' | 'unknown';
  acceptingOrders?: boolean;
  priceCents: number;
  firstLetterCents?: number;
  additionalLetterCents?: number;
  letterCount: number;
  totalLetters: number;
  totalCents: number;
  senderComplete: boolean;
  senderIssue?: string;
  letters: SprintMailQuoteLetter[];
  disclosure: string;
}

export interface SprintMailTrackedLetter {
  id: string;
  status: 'draft' | 'paid' | 'submitted' | 'in_transit' | 'delivered' | 'failed';
  recipientLabel: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingEvents?: { id?: string; type?: string; time?: string; trackingEvent?: string; location?: string }[];
  failureReason?: string;
  submittedAt?: string;
  deliveredAt?: string;
}

export interface SprintMailOrder {
  id: string;
  roundId: string;
  status: 'draft' | 'paid' | 'submitted' | 'in_transit' | 'delivered' | 'failed';
  letterCount: number;
  priceCents: number;
  createdAt: string;
  paidAt?: string;
  submittedAt?: string;
  failureReason?: string;
  letters: SprintMailTrackedLetter[];
}

function money(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function dateTime(value?: string) {
  if (!value) return '';
  return new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function errorStatus(err: unknown): number | undefined {
  return typeof err === 'object' && err !== null && 'status' in err
    ? (err as { status?: number }).status
    : undefined;
}

function readableType(type: string) {
  if (type === 'fcra611') return 'FCRA §611 dispute';
  if (type === 'mov') return 'Method-of-verification request';
  if (type === 'escalation') return 'Escalation letter';
  if (type === 'goodwill') return 'Goodwill request';
  if (type === 'pay_for_delete') return 'Settlement + deletion proposal';
  return type.replace(/_/g, ' ');
}

interface RecipientOverrideForm {
  name: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  zip: string;
}

const emptyRecipientOverride: RecipientOverrideForm = {
  name: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  zip: '',
};

function recipientOverrideComplete(value?: RecipientOverrideForm): boolean {
  return Boolean(
    value?.name.trim() &&
      value.addressLine1.trim() &&
      value.city.trim() &&
      /^[A-Za-z]{2}$/.test(value.state.trim()) &&
      /^\d{5}(-\d{4})?$/.test(value.zip.trim()),
  );
}

function recipientOverrideStarted(value?: RecipientOverrideForm): boolean {
  return Boolean(value && Object.values(value).some((entry) => entry.trim()));
}

function senderFromSavedIdentity() {
  if (typeof window === 'undefined') return undefined;
  try {
    const saved = JSON.parse(localStorage.getItem('si_dispute_identity') || '{}') as {
      fullName?: string;
      addressLine1?: string;
      addressLine2?: string;
      city?: string;
      state?: string;
      zip?: string;
      cityStateZip?: string;
    };
    // Identity fields split into city/state/zip in Dec 2026 — compose the
    // single line the mailer expects, falling back to the legacy saved value.
    const composed = [saved.city, saved.state, saved.zip].every((s) => s?.trim())
      ? `${saved.city!.trim()}, ${saved.state!.trim().toUpperCase()} ${saved.zip!.trim()}`
      : (saved.cityStateZip || '');
    if (!saved.fullName || !saved.addressLine1 || !composed) return undefined;
    return {
      fullName: saved.fullName,
      addressLine1: saved.addressLine1,
      addressLine2: saved.addressLine2 || undefined,
      cityStateZip: composed,
    };
  } catch {
    return undefined;
  }
}

export function SprintMailCheckoutCard({ roundId }: { roundId: string }) {
  const [quote, setQuote] = useState<SprintMailQuote | null>(null);
  const [recipientOverrides, setRecipientOverrides] = useState<Record<string, RecipientOverrideForm>>({});
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showAckGate, setShowAckGate] = useState(false);
  const [showMailConfirm, setShowMailConfirm] = useState(false);
  const [ackKnown, setAckKnown] = useState<boolean | null>(null);

  useEffect(() => {
    const api = getAuthenticatedApi();
    api<SprintMailQuote>(`/sprint-mail/quote?roundId=${encodeURIComponent(roundId)}`, { method: 'GET' })
      .then(setQuote)
      .catch((err) => {
        if (isEmailVerificationRequired(err)) {
          announceEmailVerificationRequired();
          setVerificationRequired(true);
        } else if (errorStatus(err) === 503) {
          setUnavailable(true);
        } else {
          setError(err instanceof Error ? err.message : 'Sprint Mail quote is unavailable');
        }
      });
  }, [roundId]);

  const recipientNeededLetters = quote?.letters.filter((letter) => letter.needsRecipientAddress) || [];
  const completeOverrideCount = recipientNeededLetters.filter((letter) => recipientOverrideComplete(recipientOverrides[letter.letterId])).length;
  const partialOverride = recipientNeededLetters.some((letter) => {
    const value = recipientOverrides[letter.letterId];
    return recipientOverrideStarted(value) && !recipientOverrideComplete(value);
  });
  const effectiveLetterCount = (quote?.letterCount || 0) + completeOverrideCount;
  const tierFirst = quote?.firstLetterCents ?? quote?.priceCents ?? 0;
  const tierAdditional = quote?.additionalLetterCents ?? quote?.priceCents ?? 0;
  const effectiveTotalCents = effectiveLetterCount > 0 ? tierFirst + (effectiveLetterCount - 1) * tierAdditional : 0;

  if (unavailable) return null;

  const runCheckout = async () => {
    setBusy(true);
    setError('');
    setVerificationRequired(false);
    try {
      const api = getAuthenticatedApi();
      const sender = senderFromSavedIdentity();
      const overrides = Object.fromEntries(
        recipientNeededLetters
          .filter((letter) => recipientOverrideComplete(recipientOverrides[letter.letterId]))
          .map((letter) => {
            const value = recipientOverrides[letter.letterId];
            return [letter.letterId, {
              name: value.name.trim(),
              addressLine1: value.addressLine1.trim(),
              addressLine2: value.addressLine2.trim() || undefined,
              city: value.city.trim(),
              state: value.state.trim().toUpperCase(),
              zip: value.zip.trim(),
            }];
          }),
      );
      const result = await api<{ url?: string }>('/sprint-mail/checkout', {
        method: 'POST',
        body: JSON.stringify({ roundId, ...(sender ? { sender } : {}), ...(Object.keys(overrides).length ? { recipientOverrides: overrides } : {}) }),
      });
      if (!result.url) throw new Error('Stripe did not return a checkout URL');
      window.location.href = result.url;
    } catch (err) {
      if (isEmailVerificationRequired(err)) {
        announceEmailVerificationRequired();
        setVerificationRequired(true);
      } else {
        setError(err instanceof Error ? err.message : 'Could not start Sprint Mail checkout');
      }
      setBusy(false);
    }
  };

  const beginCheckout = () => {
    if (partialOverride) {
      setError('Finish the recipient address you started, or clear it to leave that letter in the free self-print packet.');
      return;
    }
    setError('');
    setShowMailConfirm(true);
  };

  const checkout = async () => {
    setShowMailConfirm(false);
    if (partialOverride) {
      setError('Finish the recipient address you started, or clear it to leave that letter in the free self-print packet.');
      return;
    }
    // One-time consumer acknowledgment is shown before the first Sprint Mail
    // purchase when the user has not already signed it (e.g. packets created
    // before the gate existed). Fail open on a status-fetch error: users who
    // generated a packet already signed it at generation time, which is the
    // enforced boundary.
    let signed = ackKnown;
    if (signed === null) {
      const status = await fetchAcknowledgmentStatus();
      signed = status ? status.signed : true;
      setAckKnown(signed);
    }
    if (!signed) {
      setShowAckGate(true);
      return;
    }
    await runCheckout();
  };

  const handleAckSigned = () => {
    setAckKnown(true);
    setShowAckGate(false);
    // Seamless continuation — proceed to the checkout the user asked for.
    void runCheckout();
  };

  return (
    <section className="no-print mb-6 rounded-xl border border-blue-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wide text-blue-700">Optional mailing service</p>
          <h2 className="mt-1 text-xl font-bold text-zinc-950">Sprint Mail this packet <span className="ml-1 rounded-full bg-blue-100 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-blue-700">Beta</span></h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            We print, package, and mail your reviewed letters by USPS Certified Mail with tracking. This is only a printing and mailing service — paying does not change, improve, or guarantee any dispute outcome. You can always print free yourself below.
          </p>
        </div>
        {quote ? (
          <div className="min-w-64 rounded-lg bg-blue-50 p-4 text-sm text-blue-950">
            <div className="flex justify-between gap-6"><span>{effectiveLetterCount} letter{effectiveLetterCount === 1 ? '' : 's'} · first {money(tierFirst)}{effectiveLetterCount > 1 ? `, then ${money(tierAdditional)} each` : ''}</span><strong>{money(effectiveTotalCents)}</strong></div>
            <p className="mt-1 text-xs text-blue-800">One-time flat charge at checkout — no subscription</p>
          </div>
        ) : null}
      </div>

      {quote ? (
        <div className="mt-4 overflow-hidden rounded-lg border border-zinc-200">
          {quote.letters.map((letter) => {
            const override = recipientOverrides[letter.letterId] || emptyRecipientOverride;
            const overrideComplete = recipientOverrideComplete(override);
            const included = letter.mailable || Boolean(letter.needsRecipientAddress && overrideComplete);
            const includedLabel = letter.needsRecipientAddress && overrideComplete ? override.name : letter.recipientLabel;
            return (
              <div key={letter.letterId} className="border-b border-zinc-100 px-4 py-3 text-sm last:border-b-0">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-zinc-800">{readableType(letter.letterType)}{letter.bureau ? ` · ${letter.bureau}` : ''}</span>
                  <span className={included ? 'text-zinc-500' : 'text-amber-700'}>
                    {included ? `${includedLabel || override.name || 'Recipient'}` : letter.needsRecipientAddress ? 'Recipient address needed' : 'Self-print required'}
                  </span>
                </div>
                {letter.needsRecipientAddress ? (
                  <div className="mt-3 rounded-lg bg-zinc-50 p-3">
                    <p className="text-xs font-semibold text-zinc-700">Furnisher recipient address — verify it from the furnisher or a current statement before mailing. Leave blank to self-print this letter.</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
                      <input value={override.name} onChange={(e) => setRecipientOverrides({ ...recipientOverrides, [letter.letterId]: { ...override, name: e.target.value } })} placeholder="Furnisher / company" className="rounded-md border border-zinc-300 px-2 py-2 text-xs lg:col-span-2" />
                      <input value={override.addressLine1} onChange={(e) => setRecipientOverrides({ ...recipientOverrides, [letter.letterId]: { ...override, addressLine1: e.target.value } })} placeholder="Street or PO Box" className="rounded-md border border-zinc-300 px-2 py-2 text-xs lg:col-span-2" />
                      <input value={override.addressLine2} onChange={(e) => setRecipientOverrides({ ...recipientOverrides, [letter.letterId]: { ...override, addressLine2: e.target.value } })} placeholder="Suite/unit (optional)" className="rounded-md border border-zinc-300 px-2 py-2 text-xs" />
                      <input value={override.city} onChange={(e) => setRecipientOverrides({ ...recipientOverrides, [letter.letterId]: { ...override, city: e.target.value } })} placeholder="City" className="rounded-md border border-zinc-300 px-2 py-2 text-xs" />
                      <input value={override.state} maxLength={2} onChange={(e) => setRecipientOverrides({ ...recipientOverrides, [letter.letterId]: { ...override, state: e.target.value.toUpperCase() } })} placeholder="ST" className="rounded-md border border-zinc-300 px-2 py-2 text-xs lg:col-span-1" />
                      <input value={override.zip} maxLength={10} onChange={(e) => setRecipientOverrides({ ...recipientOverrides, [letter.letterId]: { ...override, zip: e.target.value } })} placeholder="ZIP" className="rounded-md border border-zinc-300 px-2 py-2 text-xs lg:col-span-1" />
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 text-sm text-zinc-500">Loading mailing quote...</p>
      )}

      {quote && quote.totalLetters !== effectiveLetterCount ? (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          {quote.totalLetters - effectiveLetterCount} letter{quote.totalLetters - effectiveLetterCount === 1 ? '' : 's'} will remain in the free self-print packet unless you verify and enter a recipient address above. Bureau-addressed letters are priced automatically.
        </p>
      ) : null}
      {quote?.senderIssue ? <p className="mt-3 text-xs text-amber-700">{quote.senderIssue}</p> : null}
      {verificationRequired ? <div className="mt-4"><EmailVerificationPrompt onVerified={() => setVerificationRequired(false)} /></div> : null}
      {error ? <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      {quote && quote.acceptingOrders === false ? (
        <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-sm font-semibold text-zinc-800">Print-and-mail is not taking orders yet</p>
          <p className="mt-1 text-xs leading-5 text-zinc-600">
            We do not charge for a service we cannot deliver — the mailing provider is being activated, and paid mailing opens as soon as it is live.
            Your letters are ready right now: print them free with the button on this page and mail them <strong>USPS Certified Mail</strong> from any post office
            (usually a few dollars per letter). Certified mail is what creates the delivery proof that starts the dispute clock either way.
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button onClick={beginCheckout} disabled={!quote || effectiveLetterCount === 0 || partialOverride || busy} className="rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? 'Opening secure checkout...' : quote ? `Mail ${effectiveLetterCount} letter${effectiveLetterCount === 1 ? '' : 's'} for ${money(effectiveTotalCents)}` : 'Loading...'}
          </button>
          <p className="text-xs leading-5 text-zinc-500">Review every letter before checkout. Tracking appears in your dispute dashboard after mailing.</p>
        </div>
      )}
      {showMailConfirm && quote ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Confirm mailing">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-zinc-950">Confirm before anything is mailed</h3>
            <p className="mt-3 text-sm leading-6 text-zinc-700">
              You are about to pay <strong>{money(effectiveTotalCents)}</strong> to have {effectiveLetterCount} letter{effectiveLetterCount === 1 ? '' : 's'} physically printed and mailed by USPS Certified Mail with tracking.
            </p>
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-red-800">No-refund policy</p>
              <p className="mt-1 text-xs leading-5 text-red-900">
                Once you click confirm and complete payment, <strong>the sale is final — no refunds, no cancellations, no exceptions.</strong> Printing is physical: paper, ink, envelopes, and USPS certified postage are consumed the moment your order is processed, and postage cannot be returned. If a letter is lost or delayed in the mail, USPS tracking — not a refund — is the remedy, because the mailing service was performed.
              </p>
            </div>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-5 text-zinc-600">
              <li>Letters are submitted for printing only <strong>after you confirm here and complete payment</strong> — nothing is mailed before both steps.</li>
              <li>Certified mail typically delivers in about 5-10 days. Tracking appears in your dispute dashboard as USPS reports it.</li>
              <li>This is a printing and mailing service only — it does not change, improve, or guarantee any dispute outcome.</li>
              <li>You confirmed you reviewed every letter. What prints is exactly what you reviewed.</li>
            </ul>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button onClick={() => setShowMailConfirm(false)} className="rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
                Not yet — go back
              </button>
              <button onClick={() => void checkout()} disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                {busy ? 'Opening secure checkout...' : `I understand, no refunds — continue to payment (${money(effectiveTotalCents)})`}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {showAckGate ? (
        <ConsumerAcknowledgment onSigned={handleAckSigned} onCancel={() => setShowAckGate(false)} />
      ) : null}
    </section>
  );
}

function stepState(letter: SprintMailTrackedLetter, step: 'submitted' | 'in_transit' | 'delivered') {
  const rank = { draft: 0, paid: 0, submitted: 1, in_transit: 2, delivered: 3, failed: 0 }[letter.status];
  const stepRank = { submitted: 1, in_transit: 2, delivered: 3 }[step];
  return rank >= stepRank;
}

function stepTime(letter: SprintMailTrackedLetter, step: 'submitted' | 'in_transit' | 'delivered') {
  if (step === 'submitted') return letter.submittedAt;
  if (step === 'delivered') return letter.deliveredAt;
  const event = (letter.trackingEvents || []).find((entry) => /mailed|in_transit/.test(entry.type || ''));
  return event?.time;
}

export function SprintMailOrderList({ orders, roundId }: { orders: SprintMailOrder[]; roundId?: string }) {
  const visible = orders.filter((order) => !roundId || order.roundId === roundId);
  if (!visible.length) return null;

  return (
    <div className="space-y-4">
      {visible.map((order) => (
        <section key={order.id} className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-semibold text-black dark:text-white">Sprint Mail order · {order.letterCount} letter{order.letterCount === 1 ? '' : 's'}</h3>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {money(order.priceCents)} printing + USPS Certified Mail · ordered {dateTime(order.createdAt)}
              </p>
            </div>
            <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${order.status === 'delivered' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : order.status === 'failed' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200' : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200'}`}>
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>
          {order.failureReason ? <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{order.failureReason}</p> : null}
          <div className="mt-4 space-y-4">
            {order.letters.map((letter) => (
              <article key={letter.id} className="rounded-lg border border-zinc-100 p-4 dark:border-zinc-800">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-black dark:text-white">{letter.recipientLabel}</p>
                    {letter.trackingNumber ? (
                      <a href={letter.trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400">
                        USPS tracking {letter.trackingNumber}
                      </a>
                    ) : <p className="mt-1 text-sm text-zinc-500">Tracking number pending</p>}
                  </div>
                  {letter.status === 'failed' ? <span className="text-sm font-semibold text-red-600">Mailing failed</span> : null}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {(['submitted', 'in_transit', 'delivered'] as const).map((step) => {
                    const complete = stepState(letter, step);
                    const completedAt = stepTime(letter, step);
                    return (
                      <div key={step} className="flex items-center gap-2">
                        <span className={`h-3 w-3 rounded-full ${complete ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'}`} />
                        <div>
                          <p className={`text-xs font-semibold ${complete ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-500 dark:text-zinc-400'}`}>{step.replace(/_/g, ' ')}</p>
                          {complete && completedAt ? <p className="text-[11px] text-zinc-500">{dateTime(completedAt)}</p> : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {letter.trackingEvents?.length ? (
                  <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                    Latest mail scan: {(letter.trackingEvents[letter.trackingEvents.length - 1].trackingEvent || letter.trackingEvents[letter.trackingEvents.length - 1].type || '').replace(/_/g, ' ')}
                    {letter.trackingEvents[letter.trackingEvents.length - 1].location ? ` · ${letter.trackingEvents[letter.trackingEvents.length - 1].location}` : ''}
                    {letter.trackingEvents[letter.trackingEvents.length - 1].time ? ` · ${dateTime(letter.trackingEvents[letter.trackingEvents.length - 1].time)}` : ''}
                  </p>
                ) : null}
                {letter.failureReason ? <p className="mt-3 text-xs text-red-600">{letter.failureReason}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
