import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lookupPull, US_STATES } from '../lib';
import { PullResults } from '../results';

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ lender: string }> }): Promise<Metadata> {
  const { lender } = await params;
  const result = await lookupPull(lender);
  if (!result) return { title: 'Lender not found | Credit Pulls Database' };
  return {
    title: `Which Credit Bureau Does ${result.lenderName} Pull? (By State) | Settle In Peace`,
    description: `Community-sourced data on which credit bureau ${result.lenderName} pulls — Experian, Equifax, or TransUnion — with state-by-state breakdowns from real observed credit-report inquiries.`,
    alternates: { canonical: `/credit-pulls/${lender}` },
  };
}

export default async function LenderPage({ params }: { params: Promise<{ lender: string }> }) {
  const { lender } = await params;
  const result = await lookupPull(lender);
  if (!result) notFound();

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <nav className="text-xs text-zinc-500">
        <Link href="/" className="hover:text-blue-600">Settle In Peace</Link> / <Link href="/credit-pulls" className="hover:text-blue-600">Credit Pulls Database</Link> / {result.lenderName}
      </nav>
      <h1 className="mt-3 text-3xl font-bold text-zinc-950">Which credit bureau does {result.lenderName} pull?</h1>

      <PullResults result={result} />

      <h2 className="mt-8 text-lg font-bold text-zinc-900">State-by-state breakdown</h2>
      <p className="mt-1 text-sm text-zinc-600">Lender pull behavior often varies by state. Pick yours:</p>
      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6 lg:grid-cols-10">
        {US_STATES.map((s) => (
          <Link
            key={s.abbr}
            href={`/credit-pulls/${lender}/${s.abbr.toLowerCase()}`}
            className="rounded border border-zinc-200 px-2 py-1.5 text-center text-xs font-medium text-zinc-700 hover:border-blue-400 hover:text-blue-700"
          >
            {s.abbr}
          </Link>
        ))}
      </div>

      <div className="mt-10 rounded-xl border border-blue-200 bg-blue-50 p-5">
        <h2 className="font-bold text-blue-950">Check which of your three files is strongest</h2>
        <p className="mt-1 text-sm leading-6 text-blue-900">
          Before you apply, know what each bureau says about you. Settle In Peace analyzes your credit report free —
          per-bureau differences, negative items, and inquiry impact — so you can apply where your file looks best.
        </p>
        <Link href="/register" className="mt-3 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
          Analyze my report free →
        </Link>
      </div>
    </main>
  );
}
