import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getAllCollectorSlugs, getCollectorBySlug, COLLECTORS } from '../../../content/collectors';

export function generateStaticParams() {
  return getAllCollectorSlugs().map((collector) => ({ collector }));
}

type Props = { params: Promise<{ collector: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { collector } = await params;
  const c = getCollectorBySlug(collector);
  if (!c) return { title: 'Not Found | Settle In Peace' };
  const title = `How to Dispute ${c.name} on Your Credit Report`;
  const description = `Who ${c.name} is, why they're on your credit report, and how to dispute inaccurate or incomplete items under the FCRA and FDCPA. ${c.typeLabel}. Real specifics, no hype.`;
  return {
    title: `${title} | Settle In Peace`,
    description,
    alternates: { canonical: `/collectors/${c.slug}` },
    keywords: [
      `${c.name.toLowerCase()} credit report`,
      `dispute ${c.name.toLowerCase()}`,
      `${c.name.toLowerCase()} collections`,
      `how to remove ${c.name.toLowerCase()} from credit report`,
      `${c.aliases[0]?.toLowerCase() ?? c.name.toLowerCase()} dispute`,
    ],
    openGraph: { title, description, type: 'article', images: ['/og-image.png'] },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function CollectorPage({ params }: Props) {
  const { collector } = await params;
  const c = getCollectorBySlug(collector);
  if (!c) notFound();

  const others = COLLECTORS.filter((o) => o.slug !== c.slug).slice(0, 6);

  const sharedFaqs = [
    {
      q: `Can ${c.name} be removed from my credit report?`,
      a: `It depends on accuracy. If the entry is accurate, complete, and verifiable, negative information can generally remain for up to seven years (plus 180 days) from the original delinquency — no one can truthfully promise to remove accurate information. But if anything about the entry is inaccurate or incomplete — wrong balance, wrong dates, wrong consumer, duplicate reporting, unverifiable details — you have the right to dispute it in writing, and the bureaus must investigate and correct or delete what can't be verified.`,
    },
    {
      q: `What do I do first if ${c.name} contacts me?`,
      a: `Don't ignore it, and don't pay anything before verifying. Within five days of first contact a collector must generally send a validation notice stating the amount, the creditor's name, and your dispute rights. Request validation in writing, keep copies of everything, and check the debt against your own records and credit reports before deciding how to proceed.`,
    },
    {
      q: `Can ${c.name} sue me?`,
      a: `A collector or debt owner can file suit for debts within your state's statute of limitations — but they may not sue or threaten to sue on time-barred debt (Regulation F, 12 C.F.R. § 1006.26(b)). If you're served, respond to the summons no matter what: ignoring it usually produces a default judgment. Consult a licensed attorney or legal aid office promptly.`,
    },
  ];

  const allFaqs = [...c.faqs, ...sharedFaqs];

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: allFaqs.map((f) => ({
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
      { '@type': 'ListItem', position: 2, name: 'Collection Agencies', item: 'https://settleinpeace.com/collectors' },
      { '@type': 'ListItem', position: 3, name: c.name },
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
          <Link href="/collectors" className="hover:text-blue-600 dark:hover:text-blue-400">Collection Agencies</Link>
          <span className="mx-2">/</span>
          <span className="text-zinc-700 dark:text-zinc-300">{c.name}</span>
        </nav>
      </div>

      <header className="max-w-3xl mx-auto px-4 pt-8 pb-8">
        <span className="inline-block text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 rounded-full px-3 py-1 mb-4">
          Collector Guide · {c.type === 'debt-buyer' ? 'Debt Buyer' : c.type === 'servicer' ? 'Servicer' : 'Collection Agency'}
        </span>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-black dark:text-white mb-5">
          How to Dispute {c.name} on Your Credit Report
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
          If {c.name} appeared on your credit report or contacted you out of nowhere, here&apos;s who
          they actually are, why they&apos;re collecting, what your rights are under the FCRA and FDCPA —
          and how the dispute process applies to their accounts specifically.
        </p>
      </header>

      <article className="max-w-3xl mx-auto px-4 pb-16">
        {/* Fact box */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 mb-8 bg-zinc-50 dark:bg-zinc-900/50">
          <h2 className="font-bold text-black dark:text-white mb-3">{c.name} at a glance</h2>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Type</dt>
              <dd className="text-zinc-800 dark:text-zinc-200 font-medium">{c.typeLabel}</dd>
            </div>
            {c.parent && (
              <div>
                <dt className="text-zinc-500 dark:text-zinc-400">Parent company</dt>
                <dd className="text-zinc-800 dark:text-zinc-200 font-medium">{c.parent}</dd>
              </div>
            )}
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Headquarters</dt>
              <dd className="text-zinc-800 dark:text-zinc-200 font-medium">{c.headquarters}</dd>
            </div>
            <div>
              <dt className="text-zinc-500 dark:text-zinc-400">Also appears as</dt>
              <dd className="text-zinc-800 dark:text-zinc-200 font-medium">{c.aliases.join(', ')}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-zinc-500 dark:text-zinc-400">What they collect</dt>
              <dd className="text-zinc-800 dark:text-zinc-200 font-medium">{c.collects}</dd>
            </div>
          </dl>
        </div>

        {/* CTA */}
        <div className="my-8 rounded-2xl bg-blue-600 p-6 sm:p-8 text-white">
          <h2 className="text-xl font-bold mb-2">Is the {c.aliases[0]} entry accurate?</h2>
          <p className="text-blue-100 mb-5">
            Our free software scans your credit report line by line — balances, dates, duplicate
            entries, furnisher inconsistencies — and drafts factual dispute letters you review and
            send yourself. The bureaus must verify or correct what you dispute.
          </p>
          <Link
            href="/credit-disputes"
            className="inline-block rounded-xl bg-white px-6 py-3 font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
          >
            Analyze your report free
          </Link>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          Who is {c.name}?
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">{c.whoTheyAre}</p>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          How {c.name} operates
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">{c.howTheyOperate}</p>

        {c.enforcementNote && (
          <div className="my-6 bg-amber-50 dark:bg-amber-950/40 border-l-4 border-amber-500 rounded-r-xl p-5">
            <h3 className="font-bold text-amber-900 dark:text-amber-200 mb-2">Public enforcement record</h3>
            <p className="text-amber-900 dark:text-amber-200 leading-relaxed mb-1">{c.enforcementNote.summary}</p>
            <p className="text-sm text-amber-800 dark:text-amber-300">Source: {c.enforcementNote.source}</p>
          </div>
        )}

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          Dispute angles specific to {c.name}
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">{c.disputeAngles}</p>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          Your rights under federal law
        </h2>
        <div className="space-y-4 text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p>
            <strong className="text-black dark:text-white">FCRA — accuracy of reporting.</strong> Everything
            {' '}{c.name} reports must be accurate, complete, and verifiable. Under §611 you can dispute any
            inaccurate or incomplete item with the credit bureaus in writing; the bureaus generally have
            30 days to investigate, and furnishers must correct or delete information they cannot verify
            as accurate. Under §623, furnishers have their own accuracy duties when you dispute directly.
          </p>
          <p>
            <strong className="text-black dark:text-white">FDCPA — conduct of collection.</strong> Collectors
            may not harass you, lie about the amount or legal status of a debt, threaten actions they
            can&apos;t or don&apos;t intend to take, or contact you at unreasonable hours. You can demand in
            writing that a collector stop contacting you — though that doesn&apos;t erase a legitimate debt
            or prevent a lawsuit.
          </p>
          <p>
            <strong className="text-black dark:text-white">Regulation F — time-barred debt.</strong> A
            collector may not sue or threaten to sue over debt past your{' '}
            <Link href="/statute-of-limitations" className="text-blue-600 dark:text-blue-400 underline">
              state&apos;s statute of limitations
            </Link>
            . Check your state&apos;s limitation periods before paying or acknowledging anything on an old
            account — in many states a payment restarts the clock.
          </p>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          How the dispute process applies
        </h2>
        <div className="space-y-4 text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p>
            <strong className="text-black dark:text-white">1. Get the facts in writing.</strong> Pull all
            three credit reports and compare the {c.name} entry across bureaus — and against the original
            creditor&apos;s tradeline if one exists. Discrepancies in balances, dates, and account status
            between entries are themselves factual inaccuracies.
          </p>
          <p>
            <strong className="text-black dark:text-white">2. Dispute specific inaccuracies, in writing.</strong>
            {' '}The disputes that work are specific: this balance is wrong because X, this date contradicts
            the original creditor&apos;s record, this account isn&apos;t mine, this debt is reported twice. Attach
            documentation where you have it. Generic &quot;not mine&quot; form letters are what furnisher
            verification processes are built to rubber-stamp.
          </p>
          <p>
            <strong className="text-black dark:text-white">3. Track the investigation clock.</strong> The
            bureaus generally have 30 days. If an item is verified as accurate but you never learn what was
            actually checked, method-of-verification follow-ups exist for exactly that. Our free software
            tracks every round and deadline for you.
          </p>
        </div>

        <div className="my-8 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 p-6">
          <h2 className="text-lg font-bold text-black dark:text-white mb-2">
            Do it yourself with free software
          </h2>
          <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed mb-4">
            Settle In Peace analyzes your credit report, flags factual inaccuracies in collection entries
            like this one, drafts bureau-specific dispute letters from your facts, and tracks the
            investigation deadlines. You review everything, print it, sign it, and mail it yourself — no
            one acts on your behalf, and there&apos;s no promise of outcomes: the law simply requires the
            bureaus to verify or correct what you dispute.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/credit-disputes" className="inline-block rounded-xl bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 transition-colors">
              Start free
            </Link>
            <Link href="/assessment" className="inline-block rounded-xl border border-blue-600 px-5 py-2.5 font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900 transition-colors">
              Debt relief assessment instead
            </Link>
          </div>
        </div>

        <h2 className="text-2xl font-black text-black dark:text-white mt-10 mb-4">
          Frequently asked questions — {c.name}
        </h2>
        <div className="space-y-6">
          {allFaqs.map((f) => (
            <div key={f.q}>
              <h3 className="font-bold text-black dark:text-white mb-2">{f.q}</h3>
              <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>

        <h2 className="text-lg font-bold text-black dark:text-white mt-12 mb-3">
          Guides for other collectors
        </h2>
        <div className="flex flex-wrap gap-2 mb-8">
          {others.map((o) => (
            <Link
              key={o.slug}
              href={`/collectors/${o.slug}`}
              className="rounded-full border border-zinc-200 dark:border-zinc-700 px-4 py-1.5 text-sm text-zinc-700 dark:text-zinc-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              {o.name}
            </Link>
          ))}
          <Link
            href="/collectors"
            className="rounded-full border border-blue-500 px-4 py-1.5 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950 transition-colors"
          >
            All collector guides →
          </Link>
        </div>

        <p className="text-sm text-zinc-500 dark:text-zinc-400 border-t border-zinc-200 dark:border-zinc-800 pt-6">
          Educational content compiled from public records, not legal advice. Nothing here is a
          promise of outcomes — accurate negative information generally can&apos;t be removed early, and
          anyone who promises otherwise is misleading you. Settle In Peace is software and a
          marketplace connecting consumers with independent providers — we do not provide debt
          settlement, legal, or credit repair services ourselves.
        </p>
      </article>
    </div>
  );
}
