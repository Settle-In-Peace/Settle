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

  useEffect(() => {
    setSprintMailResult(new URLSearchParams(window.location.search).get('sprint_mail'));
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
              <span>Letter {index + 1} of {packet.letters.length}</span>
              <span>{letterLabel(letter.letterType)}{letter.bureau ? ` · ${letter.bureau}` : letter.item?.furnisherName ? ` · ${letter.item.furnisherName}` : ''}</span>
            </div>
            <pre className="whitespace-pre-wrap font-serif text-[11pt] leading-[1.55] text-black">{letter.body}</pre>
          </section>
        ))}
      </main>
    </div>
  );
}
