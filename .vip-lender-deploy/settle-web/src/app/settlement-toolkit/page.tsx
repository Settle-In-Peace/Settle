'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthenticatedApi } from '../../lib/api';
import { isAuthenticated } from '../../lib/authUtils';
import LoadingSpinner from '../../components/LoadingSpinner';
import DashboardSidebar from '../../components/DashboardSidebar';

interface Debt {
  id: string;
  creditor: string;
  balance: number;
  type: string;
  status: string;
  accountLast4?: string;
}

interface Negotiation {
  id: string;
  debtId: string;
  status: NegotiationStatus;
  updatedAt: string;
}

export type NegotiationStatus =
  | 'not_started'
  | 'offer_drafted'
  | 'offer_sent'
  | 'awaiting_response'
  | 'counter_received'
  | 'agreement_in_writing'
  | 'settled'
  | 'declined'
  | 'stalled';

export const STATUS_META: Record<NegotiationStatus, { label: string; classes: string }> = {
  not_started: { label: 'Not started', classes: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400' },
  offer_drafted: { label: 'Offer drafted', classes: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' },
  offer_sent: { label: 'Offer sent', classes: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' },
  awaiting_response: { label: 'Awaiting response', classes: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300' },
  counter_received: { label: 'Counter received', classes: 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300' },
  agreement_in_writing: { label: 'Agreement in writing', classes: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
  settled: { label: 'Settled', classes: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' },
  declined: { label: 'Declined', classes: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' },
  stalled: { label: 'Stalled', classes: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300' },
};

export function StatusChip({ status }: { status: NegotiationStatus }) {
  const meta = STATUS_META[status] || STATUS_META.not_started;
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.classes}`}>{meta.label}</span>;
}

function money(value: number | string) {
  return `$${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function SettlementIndexPage() {
  const router = useRouter();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [negotiations, setNegotiations] = useState<Record<string, Negotiation>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push('/login');
      return;
    }
    (async () => {
      try {
        const api = getAuthenticatedApi();
        const [debtsData, negs] = await Promise.all([
          api<Debt[]>('/debts', { method: 'GET' }),
          api<Negotiation[]>('/settlement/negotiations', { method: 'GET' }),
        ]);
        setDebts(debtsData);
        const map: Record<string, Negotiation> = {};
        for (const n of negs) map[n.debtId] = n;
        setNegotiations(map);
      } catch {
        setError('Failed to load your debts');
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <DashboardSidebar />
        <div className="min-w-0 flex-1">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-black dark:text-white">Settle your debts yourself</h1>
            <p className="mt-2 max-w-3xl text-zinc-600 dark:text-zinc-400">
              Draft your own settlement offer letters, mail them yourself, and track each negotiation.
              You are in control of every step — no one negotiates for you, and no one charges you a
              percentage of your savings.
            </p>
          </div>

          <div className="mb-8 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-relaxed text-blue-900 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200">
            <p className="font-semibold">Before you start — read this:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>A creditor or collector <strong>does not have to accept</strong> your offer. They may decline, counter, or continue collection activity — including, in some cases, a lawsuit.</li>
              <li><strong>Never pay before the terms are in writing.</strong> A verbal promise is not an agreement.</li>
              <li>Forgiven debt over $600 may be treated as <strong>taxable income</strong> — the creditor may send you a Form 1099-C.</li>
              <li>If the balance is large or you have been served with a lawsuit, consider consulting a licensed attorney or qualified professional first.</li>
            </ul>
          </div>

          {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

          {debts.length === 0 ? (
            <div className="rounded-xl bg-white p-8 text-center shadow-md dark:bg-zinc-900">
              <p className="text-zinc-600 dark:text-zinc-400">
                You have not added any debts yet. Add the debts you want to settle on the{' '}
                <Link href="/debts" className="font-semibold text-blue-600 hover:underline">My Debts</Link> page first,
                then come back here to draft your offers.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {debts.map((debt) => {
                const neg = negotiations[debt.id];
                return (
                  <Link
                    key={debt.id}
                    href={`/settlement-toolkit/${debt.id}`}
                    className="flex flex-col gap-3 rounded-xl bg-white p-5 shadow-md transition hover:shadow-lg dark:bg-zinc-900 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-3">
                        <h2 className="text-lg font-semibold text-black dark:text-white">{debt.creditor}</h2>
                        <StatusChip status={neg?.status || 'not_started'} />
                      </div>
                      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                        {debt.type.replace(/_/g, ' ')}
                        {debt.accountLast4 ? ` · account ending in ${debt.accountLast4}` : ''}
                        {neg ? ` · updated ${new Date(neg.updatedAt).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-bold text-red-600 dark:text-red-400">{money(debt.balance)}</p>
                      <p className="text-sm font-medium text-blue-600 dark:text-blue-400">Open workspace →</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <p className="mt-8 text-xs leading-relaxed text-zinc-500 dark:text-zinc-500">
            This toolkit is educational software. It does not negotiate with anyone, does not contact your
            creditors, and does not guarantee any outcome. The letters it drafts are yours — you review them,
            you sign them, you decide whether to send them.
          </p>
        </div>
      </div>
    </div>
  );
}
