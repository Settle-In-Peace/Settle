import type { Metadata } from 'next';
import Link from 'next/link';
import { BUSINESS_CREDIT_OFFERS } from '../../config/business-credit-offers';

export const metadata: Metadata = {
  title: 'Business Credit & Funding Options | Settle In Peace',
  description:
    'Business credit cards, funding marketplaces, and credit-building tools for small-business owners — clearly labeled partner offers.',
  alternates: { canonical: '/business-credit' },
};

const FAQ_ITEMS = [
  {
    q: 'Can I get business credit if my personal credit is bad?',
    a: 'Often yes, with limits. Most business card issuers still check personal credit and require a personal guarantee, but secured business cards, revenue-based products, and vendor credit are designed around weaker personal files. No legitimate product approves without some form of underwriting.',
  },
  {
    q: 'What is the difference between business credit and personal credit?',
    a: 'They are separate files at separate bureaus. Personal credit is tracked under your SSN by Equifax, Experian, and TransUnion; business credit is tracked under your EIN (and often a D-U-N-S number) by Dun & Bradstreet, Experian Business, and Equifax Business, with their own scoring models like PAYDEX.',
  },
  {
    q: 'Do business credit cards report to personal credit bureaus?',
    a: 'It depends on the issuer. Some report only to business bureaus, some to both, and some only report to personal bureaus when you default. Always confirm reporting behavior on the issuer’s site before applying.',
  },
  {
    q: 'Does Settle In Peace provide business credit or loans?',
    a: 'No. Settle In Peace does not issue credit, lend money, or make lending decisions. Every offer on this page is provided by an independent third-party company; eligibility, approval, and terms are determined by the provider.',
  },
  {
    q: 'Does clicking a partner link cost me anything?',
    a: 'No. Settle In Peace may earn a commission if you enroll through a partner link, at no cost to you. Compensation never changes the price or terms the provider offers you.',
  },
];

const APPLY_CHECKLIST = [
  {
    title: 'Which bureau it reports to',
    description:
      'Some products report to business bureaus (Dun & Bradstreet, Experian Business), others to personal bureaus, some to both. Ask before you apply.',
  },
  {
    title: 'Personal guarantee',
    description:
      'Most small-business cards still check personal credit and require a personal guarantee — business credit does not fully replace personal credit for most small businesses.',
  },
  {
    title: 'Entity requirements',
    description:
      'Some products require an LLC or corporation; others accept sole proprietors. Confirm what your business structure qualifies for on the provider’s site.',
  },
  {
    title: 'Read the provider’s own terms',
    description:
      'APR, fees, credit limits, and rewards change — the provider’s site controls, not this page. Review their current terms before applying.',
  },
  {
    title: 'Independent companies, not vetting',
    description:
      'Every offer here is provided by an independent third party. Listing is not an endorsement — verify licensing, reviews, and complaint history before signing up.',
  },
  {
    title: 'Applications can affect credit',
    description:
      'Card and financing applications may trigger a hard inquiry. Apply for what fits rather than applying broadly.',
  },
];

/**
 * Public business-credit resources page — the landing surface for the
 * affiliate programs dossiered in docs/AFFILIATE_PROGRAMS.md.
 * Legal gate: inline FTC disclosure directly above the offer grid,
 * rel="sponsored nofollow noopener" on every outbound link, no approval
 * guarantees or score-improvement claims.
 */
export default function BusinessCreditPage() {
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_ITEMS.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        {/* Hero */}
        <div className="text-center mb-10">
          <p className="text-sm text-blue-600 dark:text-blue-400 font-semibold uppercase tracking-wide mb-2">
            For small-business owners
          </p>
          <h1 className="text-4xl font-bold text-black dark:text-white">
            Business credit &amp; funding options
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 mt-3 text-lg max-w-2xl mx-auto">
            Working on personal debt and running a business are different problems — and business
            credit is a separate system. These independent partners cover cards, credit building,
            banking, and funding marketplaces for small businesses.
          </p>
        </div>

        {/* Offer grid — sponsored partner offers */}
        <div className="text-center mb-6">
          <p className="text-sm text-blue-600 dark:text-blue-400 font-semibold uppercase tracking-wide mb-2">
            Sponsored partners
          </p>
          <p className="text-zinc-500 dark:text-zinc-400 max-w-2xl mx-auto text-sm">
            Settle In Peace may earn a commission if you enroll through these links — at no cost to
            you. Offers are provided by independent third parties; eligibility, approval, and terms
            are determined by the provider.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-16">
          {BUSINESS_CREDIT_OFFERS.map((offer) => (
            <div
              key={offer.id}
              className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col"
            >
              <span className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400 mb-2">
                {offer.tag}
              </span>
              <h3 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">{offer.name}</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 flex-1">{offer.blurb}</p>
              <a
                href={`/out/${offer.id}`}
                target="_blank"
                rel="sponsored nofollow noopener"
                className="mt-4 inline-flex justify-center items-center px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {offer.cta} →
              </a>
              {offer.providerLine && (
                <p className="mt-4 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400 border-t border-zinc-200 dark:border-zinc-800 pt-3">
                  {offer.providerLine}
                </p>
              )}
              {offer.disclaimer && (
                <p className="mt-2 text-[11px] leading-snug text-zinc-400 dark:text-zinc-500">
                  {offer.disclaimer}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Checklist */}
        <div className="mb-16">
          <div className="text-center mb-8">
            <p className="text-sm text-blue-600 dark:text-blue-400 font-semibold uppercase tracking-wide mb-2">
              Know before you apply
            </p>
            <h2 className="text-3xl font-black text-black dark:text-white">
              What to check before applying for business credit
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {APPLY_CHECKLIST.map((item) => (
              <div
                key={item.title}
                className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm"
              >
                <h3 className="text-lg font-bold text-zinc-900 dark:text-white mb-2">{item.title}</h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{item.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ */}
        <div className="mb-16 max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <p className="text-sm text-blue-600 dark:text-blue-400 font-semibold uppercase tracking-wide mb-2">
              Common questions
            </p>
            <h2 className="text-3xl font-black text-black dark:text-white">
              Business credit FAQ
            </h2>
          </div>
          <div className="space-y-4">
            {FAQ_ITEMS.map((f) => (
              <div
                key={f.q}
                className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm"
              >
                <h3 className="font-bold text-zinc-900 dark:text-white mb-2">{f.q}</h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{f.a}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Cross-links */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-xl p-6 text-white shadow-xl">
            <h3 className="text-xl font-bold mb-2">Already have an account?</h3>
            <p className="text-blue-100 mb-4">
              Members get matched business-funding options inside the dashboard — intake, matching,
              and tracked handoffs in one place.
            </p>
            <Link
              href="/dashboard/funding"
              className="inline-flex items-center px-4 py-2 bg-white text-blue-700 text-sm font-semibold rounded-lg hover:bg-blue-50 transition-colors"
            >
              Open Business Funding →
            </Link>
          </div>
          <div className="bg-white dark:bg-zinc-900 rounded-xl p-6 border border-zinc-200 dark:border-zinc-800 shadow-sm">
            <h3 className="text-xl font-bold text-zinc-900 dark:text-white mb-2">
              Working on personal debt too?
            </h3>
            <p className="text-zinc-500 dark:text-zinc-400 mb-4">
              Compare debt relief providers side by side, or take the free assessment to see what
              fits your situation.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/compare"
                className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Compare Providers →
              </Link>
              <Link
                href="/assessment"
                className="inline-flex items-center px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-black text-sm font-semibold rounded-lg transition-colors"
              >
                Free Assessment →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
