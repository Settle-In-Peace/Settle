import Link from 'next/link';
import type { Metadata } from 'next';
import { COLLECTORS } from '../../content/collectors';

export const metadata: Metadata = {
  title: 'Collection Agency Dispute Guides — Who They Are & Your Rights | Settle In Peace',
  description:
    'Guides to the largest debt collectors and debt buyers on credit reports — Midland, Portfolio Recovery, LVNV, Cavalry, and more. Who they are, what they collect, and how to dispute inaccurate or incomplete items under the FCRA and FDCPA.',
  alternates: { canonical: '/collectors' },
  keywords: [
    'collection agency on credit report',
    'how to dispute collections',
    'debt collector credit report dispute',
    'debt buyers list',
    'FCRA dispute collections',
  ],
  openGraph: {
    title: 'Collection Agency Dispute Guides',
    description:
      'Who the major debt collectors are, what they collect, and how the dispute process applies to each.',
    type: 'article',
    images: ['/og-image.png'],
  },
};

export default function CollectorsIndex() {
  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <div className="max-w-4xl mx-auto px-4 pt-8">
        <nav className="text-sm text-zinc-500 dark:text-zinc-400">
          <Link href="/" className="hover:text-blue-600 dark:hover:text-blue-400">Home</Link>
          <span className="mx-2">/</span>
          <span className="text-zinc-700 dark:text-zinc-300">Collection Agency Guides</span>
        </nav>
      </div>

      <header className="max-w-4xl mx-auto px-4 pt-8 pb-10">
        <span className="inline-block text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 rounded-full px-3 py-1 mb-4">
          Reference · National Collectors
        </span>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-black dark:text-white mb-5">
          Collection Agency Dispute Guides
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Found an unfamiliar company on your credit report? These are the largest debt collectors
          and debt buyers operating nationally — who they actually are, what kinds of debt they work,
          and the specific accuracy questions that apply to each. Whatever the collector, the rule is
          the same: everything on your credit report must be accurate, complete, and verifiable, and
          the bureaus must investigate written disputes.
        </p>
      </header>

      <article className="max-w-4xl mx-auto px-4 pb-16">
        <div className="my-8 rounded-2xl bg-blue-600 p-6 sm:p-8 text-white">
          <h2 className="text-xl font-bold mb-2">Scan your report for disputable items</h2>
          <p className="text-blue-100 mb-5">
            Our free software analyzes your credit report line by line — balances, dates, duplicate
            entries, furnisher inconsistencies — and drafts factual dispute letters you review and
            send yourself.
          </p>
          <Link
            href="/credit-disputes"
            className="inline-block rounded-xl bg-white px-6 py-3 font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
          >
            How the dispute software works
          </Link>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          Debt buyers vs. collection agencies — why it matters
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
          <strong className="text-black dark:text-white">Debt buyers</strong> (Midland Funding,
          Portfolio Recovery, LVNV, Cavalry, Jefferson Capital) purchase charged-off debt from
          original creditors and own it outright. Their accounts are old by definition, and the
          accuracy questions center on chain of title, balance inflation after charge-off, and date
          consistency with the original creditor&apos;s records.{' '}
          <strong className="text-black dark:text-white">Collection agencies</strong> (CCS, ERC,
          Transworld, AFNI, and similar) work accounts on behalf of creditors that still own the
          debt — often final bills from phone, cable, and utility providers, where billing errors
          are the classic dispute. Both must follow the same federal rules: the FDCPA governs their
          conduct, the FCRA governs what they report.
        </p>

        <div className="grid gap-4 sm:grid-cols-2 mt-8">
          {COLLECTORS.map((c) => (
            <Link
              key={c.slug}
              href={`/collectors/${c.slug}`}
              className="group rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 hover:border-blue-500 dark:hover:border-blue-500 transition-colors"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3 className="font-bold text-black dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {c.name}
                </h3>
                <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                  {c.type === 'debt-buyer' ? 'Debt buyer' : c.type === 'servicer' ? 'Servicer' : 'Agency'}
                </span>
              </div>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {c.collects}
              </p>
              <p className="text-sm font-semibold text-blue-600 dark:text-blue-400 mt-3">
                Dispute guide →
              </p>
            </Link>
          ))}
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-12 mb-4">
          Your rights in any collection dispute
        </h2>
        <div className="space-y-4 text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p>
            <strong className="text-black dark:text-white">Validation.</strong> Within five days of
            first contacting you, a collector must generally send a validation notice stating the
            amount, the creditor&apos;s name, and your right to dispute. If you dispute in writing within
            30 days, the collector must stop collection until it provides verification.
          </p>
          <p>
            <strong className="text-black dark:text-white">Accuracy.</strong> Under FCRA §611 you can
            dispute any inaccurate or incomplete item directly with the credit bureaus in writing.
            The bureaus generally have 30 days to investigate; the furnisher must correct or delete
            information it cannot verify as accurate.
          </p>
          <p>
            <strong className="text-black dark:text-white">Conduct.</strong> The FDCPA prohibits
            harassment, false statements, and unfair practices — including, under Regulation F,
            suing or threatening to sue on{' '}
            <Link href="/statute-of-limitations" className="text-blue-600 dark:text-blue-400 underline">
              time-barred debt
            </Link>
            .
          </p>
        </div>

        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-10 border-t border-zinc-200 dark:border-zinc-800 pt-6">
          Educational content compiled from public records, not legal advice. Settle In Peace is
          software and a marketplace connecting consumers with independent providers — we do not
          provide debt settlement, legal, or credit repair services ourselves.
        </p>
      </article>
    </div>
  );
}
