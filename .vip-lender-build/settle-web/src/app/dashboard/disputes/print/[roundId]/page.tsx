'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getAuthenticatedApi } from '../../../../../lib/api';
import { isAuthenticated } from '../../../../../lib/authUtils';
import { SprintMailCheckoutCard, SprintMailOrder, SprintMailOrderList } from '../../sprint-mail-ui';

interface PacketLetter {
  id: string;
  bureau?: string;
  letterType: string;
  body: string;
  userEdited?: boolean;
  editedAt?: string;
  item?: {
    furnisherName: string;
    accountLast4?: string;
  } | null;
}

interface Packet {
  round: {
    id: string;
    roundNumber: number;
    status: string;
    responseDeadline?: string;
  };
  letters: PacketLetter[];
}

/** Generated letters carry a consumer-instructions footer ("SENDING
 *  INSTRUCTIONS FOR THE CONSUMER — REMOVE THIS FOOTER BEFORE MAILING"). The
 *  footer is on-screen guidance, never part of the mailed document — forcing
 *  the consumer to hand-strip it from every letter in a packet was friction
 *  with a compliance-shaped cost. Split it out: screen shows it, print
 *  (and Sprint Mail review) shows the letter only. */
function splitInstructions(body: string): { letter: string; instructions: string | null } {
  const marker = /\n—\nSENDING INSTRUCTIONS FOR THE CONSUMER/;
  const idx = body.search(marker);
  if (idx === -1) return { letter: body, instructions: null };
  return {
    letter: body.slice(0, idx).trimEnd(),
    instructions: body.slice(idx).replace(/^\n—\n/, '').trim(),
  };
}

function letterLabel(type: string) {
  if (type === 'fcra611') return 'FCRA §611 dispute';
  if (type === 'mov') return 'Method-of-verification request';
  if (type === 'escalation') return 'Escalation letter';
  if (type === 'goodwill') return 'Goodwill request';
  if (type === 'pay_for_delete') return 'Settlement + deletion proposal';
  return type;
}

export default function DisputePacketPrintPage() {
  const params = useParams<{ roundId: string }>();
  const router = useRouter();
  const [packet, setPacket] = useState<Packet | null>(null);
  const [orders, setOrders] = useState<SprintMailOrder[]>([]);
  const [error, setError] = useState('');
  const [sprintMailResult, setSprintMailResult] = useState<string | null>(null);
  const [draftedBanner, setDraftedBanner] = useState(false);
  const [markingSent, setMarkingSent] = useState(false);
  const [markSentError, setMarkSentError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [editError, setEditError] = useState('');

  const saveLetter = async (letterId: string) => {
    setSavingId(letterId);
    setEditError('');
    try {
      const updated = await getAuthenticatedApi()<PacketLetter>(`/disputes/letters/${letterId}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: editDraft }),
      });
      setPacket((cur) => cur ? { ...cur, letters: cur.letters.map((l) => l.id === letterId ? { ...l, body: updated.body, userEdited: true, editedAt: updated.editedAt } : l) } : cur);
      setEditingId(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not save the letter');
    } finally {
      setSavingId(null);
    }
  };

  const markSentAndContinue = async () => {
    if (!packet) return;
    setMarkingSent(true);
    setMarkSentError('');
    try {
      await getAuthenticatedApi()(`/disputes/rounds/${packet.round.id}/mark-sent`, { method: 'POST', body: JSON.stringify({}) });
      router.push('/dashboard/disputes#timeline');
    } catch (err) {
      setMarkSentError(err instanceof Error ? err.message : 'Could not mark the round mailed');
      setMarkingSent(false);
    }
  };

  useEffect(() => {
    const qp = new URLSearchParams(window.location.search);
    setSprintMailResult(qp.get('sprint_mail'));
    setDraftedBanner(qp.get('drafted') === '1');
    if (!isAuthenticated()) {
      router.push('/login');
      return;
    }
    const api = getAuthenticatedApi();
    Promise.all([
      api<Packet>(`/disputes/rounds/${params.roundId}/packet`, { method: 'GET' }),
      api<SprintMailOrder[]>('/sprint-mail/orders', { method: 'GET' }).catch(() => []),
    ])
      .then(([packetResult, orderRows]) => {
        setPacket(packetResult);
        setOrders(Array.isArray(orderRows) ? orderRows : []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load packet'));
  }, [params.roundId, router]);

  useEffect(() => {
    if (sprintMailResult !== 'success') return;
    const started = Date.now();
    const interval = window.setInterval(() => {
      if (Date.now() - started > 60_000) {
        window.clearInterval(interval);
        return;
      }
      getAuthenticatedApi()<SprintMailOrder[]>('/sprint-mail/orders', { method: 'GET' })
        .then((rows) => setOrders(Array.isArray(rows) ? rows : []))
        .catch(() => undefined);
    }, 5_000);
    return () => window.clearInterval(interval);
  }, [sprintMailResult]);

  return (
    <div className="min-h-screen bg-zinc-100 text-black print:bg-white">
      <style jsx global>{`
        @media print {
          @page { margin: 0.65in; }
          body { background: white !important; }
          .no-print { display: none !important; }
          .letter-page { page-break-after: always; break-after: page; box-shadow: none !important; border: 0 !important; margin: 0 !important; width: auto !important; min-height: auto !important; padding: 0 !important; }
          .letter-page:last-child { page-break-after: auto; break-after: auto; }
        }
      `}</style>

      <div className="no-print sticky top-0 z-10 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-semibold text-zinc-950">Round {packet?.round.roundNumber ?? ''} dispute packet</h1>
            <p className="text-sm text-zinc-600">Review every letter. Print or save as PDF free, or use the optional Sprint Mail print-and-certified-mail service.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/dashboard/disputes" className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">Back</Link>
            <button onClick={() => window.print()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Print packet</button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-5xl px-4 py-8 print:p-0">
        {error ? <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700 no-print">{error}</div> : null}
        {!packet && !error ? <p className="text-zinc-600 no-print">Loading packet...</p> : null}
        {packet?.letters.length === 0 ? <p className="text-zinc-600 no-print">No letters have been generated for this round.</p> : null}

        {sprintMailResult === 'success' ? (
          <div className="no-print mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Payment received. Sprint Mail is submitting your letter packet for printing and USPS Certified Mail handling; tracking will appear here and in your dispute dashboard. This mailing service does not affect any dispute outcome.
          </div>
        ) : null}
        {sprintMailResult === 'cancelled' ? (
          <div className="no-print mb-6 rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
            Sprint Mail checkout was cancelled. No mailing charge was completed; the free print packet remains available below.
          </div>
        ) : null}

        {draftedBanner ? (
          <div className="no-print mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Your packet is ready — {packet?.letters.length ?? ''} letter{(packet?.letters.length ?? 0) === 1 ? '' : 's'} drafted. Review every letter below, edit anything inaccurate, then print free or choose Sprint Mail. Nothing is sent until you act.
          </div>
        ) : null}

        {packet && packet.letters.length > 0 ? <SprintMailCheckoutCard roundId={packet.round.id} /> : null}
        <div className="no-print mb-6">
          <SprintMailOrderList orders={orders} roundId={params.roundId} />
        </div>

        <div className="no-print mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          Consumer checklist: verify names, dates, balances, account identifiers, and every factual statement. Edit or regenerate anything inaccurate. Sign each letter. Mail by USPS Certified Mail with Return Receipt Requested and keep copies plus receipts. This packet is software-generated educational material, not legal advice.
        </div>

        {packet?.letters.map((letter, index) => (
          <section key={letter.id} className="letter-page mx-auto mb-8 min-h-[10in] w-full max-w-[8.5in] bg-white p-8 shadow-md print:shadow-none">
            <div className="no-print mb-5 flex items-center justify-between border-b border-zinc-200 pb-3 text-xs text-zinc-500">
              <span>Letter {index + 1} of {packet.letters.length}{letter.userEdited ? ' · edited by you' : ''}</span>
              <span className="flex items-center gap-3">
                <span>{letterLabel(letter.letterType)}{letter.bureau ? ` · ${letter.bureau}` : letter.item?.furnisherName ? ` · ${letter.item.furnisherName}` : ''}</span>
                {editingId === letter.id ? null : (
                  <button
                    onClick={() => { setEditingId(letter.id); setEditDraft(letter.body); setEditError(''); }}
                    className="rounded-md border border-zinc-300 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-50"
                  >
                    Edit letter
                  </button>
                )}
              </span>
            </div>
            {editingId === letter.id ? (
              <div className="no-print">
                <textarea
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  rows={28}
                  className="w-full rounded-lg border border-zinc-300 p-4 font-mono text-xs leading-5 text-black focus:border-blue-500 focus:outline-none"
                />
                {editError ? <p className="mt-2 text-xs font-medium text-red-600">{editError}</p> : null}
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => void saveLetter(letter.id)}
                    disabled={savingId === letter.id || editDraft.trim() === letter.body.trim()}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {savingId === letter.id ? 'Saving...' : 'Save changes'}
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-600 hover:bg-zinc-50"
                  >
                    Cancel
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-zinc-400">Your edited text is exactly what prints and what Sprint Mail sends. Verify every factual statement — you own the letter once you change it.</p>
              </div>
            ) : (
              <>
                <pre className="whitespace-pre-wrap font-serif text-[11pt] leading-[1.55] text-black">{splitInstructions(letter.body).letter}</pre>
                {splitInstructions(letter.body).instructions ? (
                  <div className="no-print mt-6 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-4">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-zinc-500">For you — does not print or mail</p>
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-5 text-zinc-600">{splitInstructions(letter.body).instructions}</pre>
                  </div>
                ) : null}
              </>
            )}
          </section>
        ))}

        {packet && packet.letters.length > 0 ? (
          <section className="no-print mx-auto mb-10 w-full max-w-[8.5in] rounded-xl border border-blue-200 bg-blue-50 p-6">
            <h2 className="text-base font-bold text-blue-950">Next step — get it in the mail</h2>
            {packet.round.status === 'draft' ? (
              <>
                <p className="mt-2 text-sm leading-6 text-blue-900">
                  Sign each letter, then mail them by USPS Certified Mail with Return Receipt Requested — or let Sprint Mail handle printing and certified mailing above. Once the packet is physically on its way, start the bureau response clock:
                </p>
                {markSentError ? <p className="mt-2 text-sm font-medium text-red-600">{markSentError}</p> : null}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => void markSentAndContinue()}
                    disabled={markingSent}
                    className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {markingSent ? 'Saving...' : "I've mailed this packet — start the deadline clock →"}
                  </button>
                  <Link href="/dashboard/disputes#timeline" className="text-sm font-semibold text-blue-800 hover:text-blue-600">
                    Not yet — back to my dashboard
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="mt-2 text-sm leading-6 text-blue-900">
                  This round is marked mailed{packet.round.responseDeadline ? ` — the bureau response window closes around ${new Date(packet.round.responseDeadline).toLocaleDateString()}` : ''}. Watch for the bureau response in your mailbox or portal, then record what happened.
                </p>
                <div className="mt-4">
                  <Link href="/dashboard/disputes#timeline" className="inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
                    Track the response clock →
                  </Link>
                </div>
              </>
            )}
          </section>
        ) : null}
      </main>
    </div>
  );
}
