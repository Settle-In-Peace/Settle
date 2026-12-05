import type { Metadata } from 'next';
import Link from 'next/link';
import LetterGenerator from './LetterGenerator';

export const metadata: Metadata = {
  title: 'Your Debt Relief Options — Counseling, Hardship, Validation, Settlement, Bankruptcy | Settle In Peace',
  description:
    'The honest menu of debt relief paths: nonprofit credit counseling/DMPs, creditor hardship programs, FDCPA validation letters, cease-communication rights, DIY settlement, and bankruptcy — costs, credit impact, and trade-offs for each.',
  alternates: { canonical: '/relief-options' },
};

interface ReliefPath {
  key: string;
  name: string;
  summary: string;
  bestFor: string[];
  howItWorks: string[];
  pros: string[];
  cons: string[];
  typicalCost: string;
  creditImpact: string;
  timeFrame: string;
  cautions: string[];
  actions: { label: string; kind: 'letter' | 'external' | 'internal'; ref: string }[];
}

async function getPaths(): Promise<ReliefPath[]> {
  const api = process.env.NEXT_PUBLIC_API_URL || 'https://api.settleinpeace.com';
  try {
    const res = await fetch(`${api}/relief-paths`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

export default async function ReliefOptionsPage() {
  const paths = await getPaths();

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <div className="max-w-4xl mx-auto px-4 pt-8 pb-16">
        <nav className="text-sm text-zinc-500 dark:text-zinc-400 mb-8">
          <Link href="/" className="hover:text-blue-600 dark:hover:text-blue-400">Home</Link>
          <span className="mx-2">/</span>
          <span className="text-zinc-700 dark:text-zinc-300">Relief Options</span>
        </nav>

        <header className="mb-10">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-black dark:text-white mb-5">
            Every Real Path Out of Debt — and What Each One Actually Costs
          </h1>
          <p className="text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-3xl">
            No sales pitch. These are the six legitimate ways people resolve unpayable debt —
            what each costs, what it does to your credit, and the trade-offs nobody advertises.
            This page is education, not legal or financial advice.
          </p>
        </header>

        {paths.length === 0 && (
          <p className="text-zinc-500 dark:text-zinc-400 mb-8">
            The catalog is temporarily unavailable — please check back shortly.
          </p>
        )}

        <div className="space-y-8">
          {paths.map((p) => (
            <section
              key={p.key}
              id={p.key}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8"
            >
              <h2 className="text-2xl font-bold text-black dark:text-white mb-3">{p.name}</h2>
              <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed mb-5">{p.summary}</p>

              <div className="grid sm:grid-cols-3 gap-4 mb-5 text-sm">
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900 p-4">
                  <div className="font-semibold text-black dark:text-white mb-1">Cost</div>
                  <div className="text-zinc-600 dark:text-zinc-400">{p.typicalCost}</div>
                </div>
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900 p-4">
                  <div className="font-semibold text-black dark:text-white mb-1">Credit impact</div>
                  <div className="text-zinc-600 dark:text-zinc-400">{p.creditImpact}</div>
                </div>
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900 p-4">
                  <div className="font-semibold text-black dark:text-white mb-1">Time frame</div>
                  <div className="text-zinc-600 dark:text-zinc-400">{p.timeFrame}</div>
                </div>
              </div>

              <details className="mb-4">
                <summary className="cursor-pointer font-semibold text-blue-600 dark:text-blue-400">
                  How it works, pros &amp; cons
                </summary>
                <div className="grid sm:grid-cols-2 gap-6 mt-4 text-sm">
                  <div>
                    <h3 className="font-semibold text-black dark:text-white mb-2">How it works</h3>
                    <ol className="list-decimal list-inside space-y-1 text-zinc-600 dark:text-zinc-400">
                      {p.howItWorks.map((s, i) => <li key={i}>{s}</li>)}
                    </ol>
                  </div>
                  <div>
                    <h3 className="font-semibold text-black dark:text-white mb-2">Trade-offs</h3>
                    <ul className="space-y-1 text-zinc-600 dark:text-zinc-400">
                      {p.cons.map((c, i) => <li key={i}>• {c}</li>)}
                    </ul>
                    {p.cautions.length > 0 && (
                      <div className="mt-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-amber-800 dark:text-amber-200">
                        {p.cautions.map((c, i) => <div key={i}>⚠ {c}</div>)}
                      </div>
                    )}
                  </div>
                </div>
              </details>

              <div className="flex flex-wrap gap-3">
                {p.actions.map((a) =>
                  a.kind === 'external' ? (
                    <a
                      key={a.ref}
                      href={a.ref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:border-blue-500 transition-colors"
                    >
                      {a.label} ↗
                    </a>
                  ) : a.kind === 'internal' ? (
                    <Link
                      key={a.ref}
                      href={a.ref}
                      className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:border-blue-500 transition-colors"
                    >
                      {a.label}
                    </Link>
                  ) : (
                    <a
                      key={a.ref}
                      href={`#letter-generator`}
                      data-letter={a.ref}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
                    >
                      {a.label}
                    </a>
                  ),
                )}
              </div>
            </section>
          ))}
        </div>

        <section className="mt-12 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-black dark:text-white">Negative items on your credit report?</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Use the free dispute workspace to organize collections, charge-offs, late payments, and other questionable items. The software explains strategy options and drafts letters you review and send yourself.
              </p>
            </div>
            <Link href="/credit-disputes" className="shrink-0 rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-blue-700 transition-colors">
              Explore credit disputes
            </Link>
          </div>
        </section>

        <section id="letter-generator" className="mt-12 rounded-2xl border-2 border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-black dark:text-white mb-2">
            Generate Your Letters
          </h2>
          <p className="text-zinc-600 dark:text-zinc-400 mb-6">
            Federal law gives you real paper tools. Fill in the details once — we generate the
            document, you review it and send or file it yourself: letters go by certified mail,
            and CFPB complaint packets are filed by you at consumerfinance.gov. Documents are
            generated in your account session and never stored on our servers.
          </p>
          <LetterGenerator />
        </section>

        <p className="mt-10 text-xs text-zinc-400 dark:text-zinc-500 leading-relaxed">
          Educational content only — not legal, financial, or tax advice. Laws change and outcomes
          depend on your facts; consult a licensed attorney or qualified professional about your
          situation. Settle In Peace is a software platform and does not itself settle debts or
          provide legal services.
        </p>
      </div>
    </div>
  );
}
