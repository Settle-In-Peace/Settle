import Link from 'next/link';
import type { Metadata } from 'next';
import { STATES } from '../../content/states';

export const metadata: Metadata = {
  title: 'Statute of Limitations on Debt by State — All 50 States | Settle In Peace',
  description:
    'How long can a creditor or collector sue you for credit card debt? Statute of limitations periods for credit cards and written contracts in all 50 states, with official statute citations.',
  alternates: { canonical: '/statute-of-limitations' },
  keywords: [
    'statute of limitations on debt',
    'statute of limitations credit card debt',
    'how long can a debt collector sue you',
    'time-barred debt',
    'debt collection statute of limitations by state',
  ],
  openGraph: {
    title: 'Statute of Limitations on Debt by State — All 50 States',
    description:
      'Credit card and written-contract limitation periods for all 50 states with official statute citations.',
    type: 'article',
    images: ['/og-image.png'],
  },
};

export default function StatuteOfLimitationsIndex() {
  const sorted = [...STATES].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <div className="max-w-4xl mx-auto px-4 pt-8">
        <nav className="text-sm text-zinc-500 dark:text-zinc-400">
          <Link href="/" className="hover:text-blue-600 dark:hover:text-blue-400">Home</Link>
          <span className="mx-2">/</span>
          <span className="text-zinc-700 dark:text-zinc-300">Statute of Limitations on Debt</span>
        </nav>
      </div>

      <header className="max-w-4xl mx-auto px-4 pt-8 pb-10">
        <span className="inline-block text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 rounded-full px-3 py-1 mb-4">
          Reference · All 50 States
        </span>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-black dark:text-white mb-5">
          Statute of Limitations on Debt by State
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Every state sets a deadline for how long a creditor or collector can sue you over an unpaid
          debt. Once that deadline passes, the debt becomes &quot;time-barred&quot; — a collector can still
          ask you to pay, but suing you or threatening to sue over it violates federal law, and they
          generally cannot win in court if you appear and raise the defense. These are the limitation
          periods for credit card and written-contract debt in all 50 states, with citations to the
          official statutes.
        </p>
      </header>

      <article className="max-w-4xl mx-auto px-4 pb-16">
        <div className="my-8 rounded-2xl bg-blue-600 p-6 sm:p-8 text-white">
          <h2 className="text-xl font-bold mb-2">Dealing with collections right now?</h2>
          <p className="text-blue-100 mb-5">
            Our free software analyzes your credit report for inaccurate or incomplete collection
            entries and drafts factual dispute letters you review and send yourself. The bureaus
            must verify or correct what you dispute.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/credit-disputes"
              className="inline-block rounded-xl bg-white px-6 py-3 font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
            >
              How the dispute process works
            </Link>
            <Link
              href="/assessment"
              className="inline-block rounded-xl border border-white/40 px-6 py-3 font-semibold text-white hover:bg-white/10 transition-colors"
            >
              Free 2-minute assessment
            </Link>
          </div>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          Credit card debt limitation periods — quick reference table
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-6">
          The credit card column shows the period most commonly applied to credit card suits in
          each state — but classification can depend on how the creditor pleads the account (open
          account, account stated, or written contract), and the written-contract column is the
          fallback reference. Always verify the current rule for your specific situation with a
          licensed attorney in your state.
        </p>

        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-zinc-50 dark:bg-zinc-900 text-left">
                <th className="px-4 py-3 font-bold text-black dark:text-white">State</th>
                <th className="px-4 py-3 font-bold text-black dark:text-white">Credit cards / open accounts</th>
                <th className="px-4 py-3 font-bold text-black dark:text-white">Written contracts</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((s) => (
                <tr key={s.slug} className="border-t border-zinc-100 dark:border-zinc-800">
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/statute-of-limitations/${s.slug}`}
                      className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {s.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">{s.creditCardSol.period}</td>
                  <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">{s.writtenContractSol.period}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-12 mb-4">
          What &quot;time-barred&quot; actually means
        </h2>
        <div className="space-y-4 text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p>
            An expired statute of limitations does not erase a debt. Collectors can still contact
            you and ask for payment. What changes is litigation: under the federal debt collection
            rule (Regulation F, 12 C.F.R. § 1006.26(b)), a debt collector may not sue — or threaten
            to sue — to collect a time-barred debt. If a collector does sue anyway, the limitation
            is an affirmative defense: it only protects you if you respond to the lawsuit and raise
            it. Ignoring a summons usually produces a default judgment regardless of the debt&apos;s age.
          </p>
          <p>
            The statute of limitations is also completely separate from credit reporting. A collection
            account can generally remain on your credit report for seven years (plus 180 days) from
            the date of first delinquency under FCRA §605 — whether or not the litigation clock has
            expired. The two clocks measure different things and almost never match.
          </p>
          <p>
            In many states, a partial payment or a written acknowledgment of the debt can restart the
            limitation clock entirely. That is why consumer attorneys consistently warn against making
            small &quot;good faith&quot; payments or signing anything on old accounts before checking your
            state&apos;s revival rules — each state page below includes the revival and tolling notes from
            its statute where they exist.
          </p>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-12 mb-4">
          If a collector is reporting inaccurate information
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
          Whether or not a debt is time-barred, everything on your credit report must be accurate,
          complete, and verifiable. Balances that include improper fees, dates that contradict the
          original creditor&apos;s records, duplicate entries, or accounts that aren&apos;t yours are factual
          inaccuracies — and the bureaus must investigate written disputes and correct or delete
          what can&apos;t be verified.{' '}
          <Link href="/credit-disputes" className="text-blue-600 dark:text-blue-400 underline">
            Learn how the dispute process works
          </Link>{' '}
          or read our guides for{' '}
          <Link href="/collectors" className="text-blue-600 dark:text-blue-400 underline">
            specific collection agencies
          </Link>
          .
        </p>

        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-10 border-t border-zinc-200 dark:border-zinc-800 pt-6">
          Educational reference data compiled from official state statutes, not legal advice.
          Limitation rules can turn on account classification and case law — verify your specific
          situation with a licensed attorney in your state. Settle In Peace is software and a
          marketplace connecting consumers with independent providers — we do not provide debt
          settlement, legal, or credit repair services ourselves.
        </p>
      </article>
    </div>
  );
}
