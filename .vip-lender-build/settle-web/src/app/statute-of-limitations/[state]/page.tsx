import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getAllStateSlugs, getStateBySlug, STATES } from '../../../content/states';

export function generateStaticParams() {
  return getAllStateSlugs().map((state) => ({ state }));
}

type Props = { params: Promise<{ state: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { state } = await params;
  const s = getStateBySlug(state);
  if (!s) return { title: 'Not Found | Settle In Peace' };
  const title = `Statute of Limitations on Debt in ${s.name}`;
  const description = `${s.name} statute of limitations: ${s.creditCardSol.period} for credit card debt (${s.creditCardSol.citation}), ${s.writtenContractSol.period} for written contracts. Revival rules, time-barred debt rights, and what expiration actually means.`;
  return {
    title: `${title} | Settle In Peace`,
    description,
    alternates: { canonical: `/statute-of-limitations/${s.slug}` },
    keywords: [
      `statute of limitations on debt in ${s.name}`,
      `${s.name} statute of limitations credit card debt`,
      `how long can a debt collector sue you in ${s.name}`,
      `time-barred debt ${s.name}`,
      `${s.abbr} debt collection laws`,
    ],
    openGraph: { title, description, type: 'article', images: ['/og-image.png'] },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function StateSolPage({ params }: Props) {
  const { state } = await params;
  const s = getStateBySlug(state);
  if (!s) notFound();

  const neighbors = STATES.filter((o) => o.slug !== s.slug)
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8);

  const faq = [
    {
      q: `How long can a creditor sue me for credit card debt in ${s.name}?`,
      a: `The commonly-applied limitation period for credit card debt in ${s.name} is ${s.creditCardSol.period} under ${s.creditCardSol.citation}. Which period applies can depend on how the claim is pleaded — as an open account, account stated, or written contract — so verify with a licensed ${s.name} attorney. Once the applicable period expires, the debt is time-barred: a collector may not sue or threaten to sue over it under federal law, though they may still contact you requesting payment.`,
    },
    {
      q: `Does the statute of limitations erase my debt in ${s.name}?`,
      a: `No. An expired limitation period is a defense against being sued — it does not cancel the debt or remove it from your credit report. Collection accounts can generally remain on credit reports for seven years (plus 180 days) from the date of first delinquency under FCRA §605, regardless of the litigation deadline.`,
    },
    {
      q: `Can a payment restart the statute of limitations in ${s.name}?`,
      a: `In many states a partial payment or written acknowledgment can restart the limitation clock. ${s.creditCardSol.note} Because revival rules are state-specific and sometimes turn on exact wording, check ${s.name}'s current rule before making any payment or written statement on an old account — a small "good faith" payment can reset the clock entirely in some states.`,
    },
    {
      q: `What should I do if a collector sues me for time-barred debt in ${s.name}?`,
      a: `Respond to the lawsuit — never ignore it. The limitation period is an affirmative defense that only protects you if you raise it; ignoring a summons usually produces a default judgment regardless of the debt's age. Under Regulation F (12 C.F.R. § 1006.26(b)) collectors may not sue or threaten to sue on time-barred debt at all, so a filing over provably time-barred debt may itself violate federal law. Consult a licensed attorney or your local legal aid office promptly.`,
    },
  ];

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://settleinpeace.com' },
      { '@type': 'ListItem', position: 2, name: 'Statute of Limitations', item: 'https://settleinpeace.com/statute-of-limitations' },
      { '@type': 'ListItem', position: 3, name: s.name },
    ],
  };

  return (
    <div className="min-h-screen bg-white dark:bg-black">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />

      <div className="max-w-3xl mx-auto px-4 pt-8">
        <nav className="text-sm text-zinc-500 dark:text-zinc-400">
          <Link href="/" className="hover:text-blue-600 dark:hover:text-blue-400">Home</Link>
          <span className="mx-2">/</span>
          <Link href="/statute-of-limitations" className="hover:text-blue-600 dark:hover:text-blue-400">Statute of Limitations</Link>
          <span className="mx-2">/</span>
          <span className="text-zinc-700 dark:text-zinc-300">{s.name}</span>
        </nav>
      </div>

      <header className="max-w-3xl mx-auto px-4 pt-8 pb-8">
        <span className="inline-block text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 rounded-full px-3 py-1 mb-4">
          State Reference · {s.abbr}
        </span>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-black dark:text-white mb-5">
          Statute of Limitations on Debt in {s.name}
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {s.name} gives creditors and collectors a limited window to sue over unpaid debt.
          For credit card accounts the commonly-applied period is{' '}
          <strong className="text-black dark:text-white">{s.creditCardSol.period}</strong>; for
          written contracts it&apos;s{' '}
          <strong className="text-black dark:text-white">{s.writtenContractSol.period}</strong>.
          Here&apos;s exactly what the statutes say, what expiration does and doesn&apos;t change,
          and the revival traps to know before paying anything on an old account.
        </p>
      </header>

      <article className="max-w-3xl mx-auto px-4 pb-16">
        {/* CTA */}
        <div className="my-8 rounded-2xl bg-blue-600 p-6 sm:p-8 text-white">
          <h2 className="text-xl font-bold mb-2">Collections on your credit report?</h2>
          <p className="text-blue-100 mb-5">
            Time-barred or not, every collection entry must be accurate, complete, and verifiable.
            Our free software scans your report for factual inaccuracies and drafts dispute letters
            you review and send yourself — the bureaus must verify or correct what you dispute.
          </p>
          <Link
            href="/credit-disputes"
            className="inline-block rounded-xl bg-white px-6 py-3 font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
          >
            See how the dispute process works
          </Link>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          {s.name}&apos;s limitation periods for consumer debt
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 mb-5">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5">
            <h3 className="font-bold text-black dark:text-white mb-1">Credit cards / open accounts</h3>
            <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mb-2">{s.creditCardSol.period}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{s.creditCardSol.citation}</p>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5">
            <h3 className="font-bold text-black dark:text-white mb-1">Written contracts</h3>
            <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mb-2">{s.writtenContractSol.period}</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{s.writtenContractSol.citation}</p>
          </div>
        </div>

        <h3 className="text-xl font-bold text-black dark:text-white mt-8 mb-3">What the statute says</h3>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
          {s.creditCardSol.note}
        </p>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
          On written contracts: {s.writtenContractSol.note}
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed mb-4">
          Primary sources:{' '}
          <a href={s.creditCardSol.officialUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline">
            {s.creditCardSol.citation}
          </a>{' '}
          and{' '}
          <a href={s.writtenContractSol.officialUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline">
            {s.writtenContractSol.citation}
          </a>
          . Verify the current rule for your debt type with a licensed attorney — account
          classification can turn on {s.name} case law.
        </p>

        {s.consumerProtection && (
          <div className="my-6 bg-blue-50 dark:bg-blue-950/40 border-l-4 border-blue-500 rounded-r-xl p-5">
            <h3 className="font-bold text-blue-900 dark:text-blue-200 mb-2">
              {s.name}-specific consumer protection: {s.consumerProtection.name}
            </h3>
            <p className="text-blue-900 dark:text-blue-200 leading-relaxed mb-2">
              {s.consumerProtection.summary}
            </p>
            <p className="text-sm text-blue-800 dark:text-blue-300">
              {s.consumerProtection.citation} —{' '}
              <a href={s.consumerProtection.url} target="_blank" rel="noopener noreferrer" className="underline">
                official text
              </a>
            </p>
          </div>
        )}

        {s.communityProperty && (
          <div className="my-6 bg-amber-50 dark:bg-amber-950/40 border-l-4 border-amber-500 rounded-r-xl p-5">
            <p className="text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
              {s.name} is a community property state. Debts incurred during a marriage can often be
              treated as joint obligations — which can affect whose limitation clock matters and how
              collection liability applies to spouses. Worth professional advice before making
              decisions on old joint accounts.
            </p>
          </div>
        )}

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          What expiration does — and doesn&apos;t — change
        </h2>
        <div className="space-y-4 text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p>
            <strong className="text-black dark:text-white">It does:</strong> end the collector&apos;s
            ability to win a lawsuit — if you respond and raise the defense. Under Regulation F
            (12 C.F.R. § 1006.26(b)), a debt collector may not sue or threaten to sue to collect a
            time-barred debt, period. A collection suit filed on provably time-barred debt can
            itself violate the FDCPA.
          </p>
          <p>
            <strong className="text-black dark:text-white">It doesn&apos;t:</strong> erase the debt,
            stop collection letters and calls, or remove the account from your credit report. Credit
            reporting follows a separate federal clock — seven years plus 180 days from the date of
            first delinquency under FCRA §605 — that has nothing to do with {s.name}&apos;s litigation
            deadline.
          </p>
          <p>
            <strong className="text-black dark:text-white">The trap:</strong> in many states a
            partial payment, or sometimes even a written acknowledgment that you owe the debt,
            revives the limitation period and restarts the clock from zero. Before paying anything
            on an old {s.name} account — even a small &quot;good faith&quot; amount a collector suggests —
            understand the revival rule quoted in the statute notes above.
          </p>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          The credit-report angle: accuracy requirements don&apos;t expire
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
          Whatever the status of the litigation clock, everything a collector reports to the credit
          bureaus must be accurate, complete, and verifiable — every month they report it. Balances
          inflated by improper interest, delinquency dates that contradict the original creditor&apos;s
          tradeline (which can illegally extend reporting time), duplicate entries from debt resales,
          and accounts that belong to someone else are all factual inaccuracies. Under FCRA §611 the
          bureaus must investigate written disputes, and furnishers must correct or delete what they
          can&apos;t verify.{' '}
          <Link href="/credit-disputes" className="text-blue-600 dark:text-blue-400 underline">
            Our free software
          </Link>{' '}
          analyzes your report for exactly these issues and drafts factual dispute letters you
          review and send yourself. Dealing with a specific collector? Read our{' '}
          <Link href="/collectors" className="text-blue-600 dark:text-blue-400 underline">
            collection agency dispute guides
          </Link>
          .
        </p>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          Frequently asked questions — {s.name}
        </h2>
        <div className="space-y-6">
          {faq.map((f) => (
            <div key={f.q}>
              <h3 className="font-bold text-black dark:text-white mb-2">{f.q}</h3>
              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>

        <div className="my-10 rounded-2xl bg-blue-600 p-6 sm:p-8 text-white">
          <h2 className="text-xl font-bold mb-2">Check your options in {s.name}</h2>
          <p className="text-blue-100 mb-5">
            Answer a few questions and compare the debt relief paths available to {s.name} residents —
            free, no phone call required.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/assessment" className="inline-block rounded-xl bg-white px-6 py-3 font-semibold text-blue-700 hover:bg-blue-50 transition-colors">
              Start the free assessment
            </Link>
            <Link href={`/debt-relief/${s.slug}`} className="inline-block rounded-xl border border-white/40 px-6 py-3 font-semibold text-white hover:bg-white/10 transition-colors">
              Debt relief in {s.name}
            </Link>
          </div>
        </div>

        <h2 className="text-lg font-bold text-black dark:text-white mt-10 mb-3">
          Statute of limitations in other states
        </h2>
        <div className="flex flex-wrap gap-2 mb-8">
          {neighbors.map((n) => (
            <Link
              key={n.slug}
              href={`/statute-of-limitations/${n.slug}`}
              className="rounded-full border border-zinc-200 dark:border-zinc-700 px-4 py-1.5 text-sm text-zinc-700 dark:text-zinc-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              {n.name}
            </Link>
          ))}
          <Link
            href="/statute-of-limitations"
            className="rounded-full border border-blue-500 px-4 py-1.5 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950 transition-colors"
          >
            All 50 states →
          </Link>
        </div>

        <p className="text-sm text-zinc-500 dark:text-zinc-400 border-t border-zinc-200 dark:border-zinc-800 pt-6">
          Educational reference data compiled from official {s.name} statutes, not legal advice.
          Settle In Peace is software and a marketplace connecting consumers with independent
          providers — we do not provide debt settlement, legal, or credit repair services ourselves.
        </p>
      </article>
    </div>
  );
}
