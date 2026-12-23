import type { Metadata } from 'next';
import Link from 'next/link';
import { directory } from './lib';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Which Credit Bureau Does Each Lender Pull? — Credit Pulls Database | Settle In Peace',
  description:
    'Community-sourced data on which credit bureau — Experian, Equifax, or TransUnion — each bank and lender pulls, broken down by state. Based on real observed credit-report inquiries.',
  alternates: { canonical: '/credit-pulls' },
};

export default async function CreditPullsIndex() {
  const lenders = await directory();

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <nav className="text-xs text-zinc-500"><Link href="/" className="hover:text-blue-600">Settle In Peace</Link> / Credit Pulls Database</nav>
      <h1 className="mt-3 text-3xl font-bold text-zinc-950">Which credit bureau does each lender pull?</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-zinc-600">
        Lenders don&apos;t publish which bureau they pull — and it often varies by state. This database aggregates{' '}
        <strong>real observed credit-report inquiries</strong> contributed by consumers, plus published community research,
        into per-state estimates. Applying for credit? Knowing which bureau a lender checks lets you put your strongest file forward.
      </p>
      <p className="mt-2 max-w-3xl rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">
        Community-sourced estimates — lender behavior varies by product, state, and over time. No outcome is guaranteed;
        verify with the lender before applying if the bureau matters to you.
      </p>

      <h2 className="mt-8 text-lg font-bold text-zinc-900">Browse lenders</h2>
      {lenders.length ? (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {lenders.map((l) => (
            <Link
              key={l.key}
              href={`/credit-pulls/${l.key}`}
              className="rounded-lg border border-zinc-200 px-4 py-3 text-sm font-medium text-zinc-800 hover:border-blue-400 hover:text-blue-700"
            >
              {l.displayName}
              <span className="mt-0.5 block text-xs font-normal text-zinc-500">{l.type.replace(/_/g, ' ')} · {l.observations} observations</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-zinc-500">Database is initializing — check back shortly.</p>
      )}

      <div className="mt-10 rounded-xl border border-blue-200 bg-blue-50 p-5">
        <h2 className="font-bold text-blue-950">Know what&apos;s on your reports before you apply</h2>
        <p className="mt-1 text-sm leading-6 text-blue-900">
          Settle In Peace analyzes your credit reports free — negative items, inquiry impact, and per-bureau differences —
          and drafts factual dispute letters you review and print yourself. Free consumer-directed software.
        </p>
        <Link href="/register" className="mt-3 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
          Analyze my report free →
        </Link>
      </div>
    </main>
  );
}
