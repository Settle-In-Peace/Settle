import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lookupPull, stateName, US_STATES } from '../../lib';
import { PullResults } from '../../results';

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ lender: string; state: string }> }): Promise<Metadata> {
  const { lender, state } = await params;
  const abbr = state.toUpperCase();
  const result = await lookupPull(lender, abbr);
  const name = result?.lenderName || lender;
  return {
    title: `Which Credit Bureau Does ${name} Pull in ${stateName(abbr)}? | Settle In Peace`,
    description: `Community-sourced data on which credit bureau ${name} pulls in ${stateName(abbr)} — Experian, Equifax, or TransUnion — from real observed credit-report inquiries.`,
    alternates: { canonical: `/credit-pulls/${lender}/${state.toLowerCase()}` },
  };
}

export default async function LenderStatePage({ params }: { params: Promise<{ lender: string; state: string }> }) {
  const { lender, state } = await params;
  const abbr = state.toUpperCase();
  if (!US_STATES.some((s) => s.abbr === abbr)) notFound();
  const result = await lookupPull(lender, abbr);
  if (!result) notFound();
  const sName = stateName(abbr);

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <nav className="text-xs text-zinc-500">
        <Link href="/" className="hover:text-blue-600">Settle In Peace</Link> / <Link href="/credit-pulls" className="hover:text-blue-600">Credit Pulls Database</Link>{' '}
        / <Link href={`/credit-pulls/${lender}`} className="hover:text-blue-600">{result.lenderName}</Link> / {sName}
      </nav>
      <h1 className="mt-3 text-3xl font-bold text-zinc-950">Which credit bureau does {result.lenderName} pull in {sName}?</h1>

      <PullResults result={result} stateLabel={sName} />

      {result.stateSamples === 0 ? (
        <p className="mt-3 rounded-lg bg-zinc-50 p-3 text-xs leading-5 text-zinc-600">
          No {sName}-specific verified observations yet — this estimate uses national data. {sName} observations are added automatically as consumers import their credit reports.
        </p>
      ) : null}

      <div className="mt-8">
        <h2 className="text-sm font-bold text-zinc-900">{result.lenderName} in other states</h2>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {US_STATES.filter((s) => s.abbr !== abbr).map((s) => (
            <Link key={s.abbr} href={`/credit-pulls/${lender}/${s.abbr.toLowerCase()}`} className="rounded border border-zinc-200 px-2 py-1 text-xs text-zinc-600 hover:border-blue-400 hover:text-blue-700">
              {s.abbr}
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-10 rounded-xl border border-blue-200 bg-blue-50 p-5">
        <h2 className="font-bold text-blue-950">Applying in {sName}? Know your strongest bureau first</h2>
        <p className="mt-1 text-sm leading-6 text-blue-900">
          Your three bureau files can differ significantly. Settle In Peace analyzes your credit report free and shows
          per-bureau differences — so you can time applications and target lenders that pull your best file.
        </p>
        <Link href="/register" className="mt-3 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
          Analyze my report free →
        </Link>
      </div>
    </main>
  );
}
