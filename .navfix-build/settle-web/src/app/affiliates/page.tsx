import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Affiliate Partners — Earn Referring Credit Monitoring | Settle In Peace',
  description:
    'Credit repair professionals and financial coaches: refer credit monitoring memberships through our bureau partner program and earn recurring commissions.',
  alternates: { canonical: '/affiliates' },
};

const REFERRAL_URL = 'https://myfreescorenow.com/company/reference-affiliate-request/U2c4cDc4amc=';

/**
 * Affiliate recruitment surface for the MFSN referral program. Copy rules:
 * no income projections, no earnings claims — the program terms speak for
 * themselves on the partner's page. The inline FTC disclosure (we benefit
 * from referrals) is mandatory and must stay adjacent to the link.
 */
export default function AffiliatesPage() {
  return (
    <main className="min-h-screen bg-white dark:bg-zinc-950">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-600 inline-block mb-8">
          ← Settle In Peace
        </Link>
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">Partner programs</p>
        <h1 className="mt-3 text-4xl font-bold text-black dark:text-white leading-tight">
          Already help people with their credit? Add a recurring revenue stream.
        </h1>
        <div className="mt-6 space-y-4 text-zinc-600 dark:text-zinc-400">
          <p>
            Credit repair professionals, financial coaches, and debt-relief counselors all face the
            same gap: clients need ongoing credit monitoring, but most practitioners have no clean
            way to offer it. Our credit bureau partner, MyFreeScoreNow, runs an affiliate program
            built for exactly that — you refer clients to their 3-bureau monitoring membership,
            and the program pays you recurring monthly commissions for as long as each referral
            stays enrolled.
          </p>
          <p>
            Affiliates get their own branded enrollment links, a member dashboard, plan options
            they control, and one free membership of their own. Program terms, commission
            structures, and payout details are published by MyFreeScoreNow during signup — review
            them there before enrolling.
          </p>
        </div>

        <div className="mt-8 rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-6">
          <h2 className="font-bold text-black dark:text-white text-lg">Apply through our referral link</h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Applications go to MyFreeScoreNow directly — they review, approve, and provision your
            affiliate account.
          </p>
          <a
            href={REFERRAL_URL}
            target="_blank"
            rel="sponsored nofollow noopener"
            className="mt-4 inline-block rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
          >
            Apply as an affiliate →
          </a>
          <p className="mt-3 text-xs text-zinc-500">
            Disclosure: this is a referral link — Settle In Peace may earn bonus commissions from
            MyFreeScoreNow when affiliates enroll through it and generate sales, at no cost to you.
            Settle In Peace does not employ, vet, or endorse individual affiliates, and earnings
            depend entirely on your own referrals — no income is promised or implied.
          </p>
        </div>

        <div className="mt-10 text-sm text-zinc-500">
          <p>
            Running a debt-relief operation instead?{' '}
            <Link href="/providers" className="text-blue-600 hover:underline">
              See the provider marketplace
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
