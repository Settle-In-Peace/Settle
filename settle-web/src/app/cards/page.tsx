import type { Metadata } from 'next';
import Link from 'next/link';
import { getApprovedOffers, STAGE_LABELS } from '../../lib/card-offers/catalog';
import type { RebuildStage } from '../../lib/card-offers/types';
import AffiliateDisclosure from '../../components/affiliate-disclosure';

export const metadata: Metadata = {
  title: 'Cards for Every Rebuild Stage | Settle In Peace',
  description:
    'Credit cards matched to where you are in your rebuild — secured and credit-builder cards for starting out, first unsecured cards as your file recovers.',
  alternates: { canonical: '/cards' },
};

const STAGE_ORDER: RebuildStage[] = ['starting', 'mid-rebuild', 'graduating'];

const STAGE_COPY: Record<RebuildStage, string> = {
  starting:
    'No positive history yet, or a thin file. These cards are built for exactly that — they report to the bureaus so the good behavior you put in actually shows up.',
  'mid-rebuild':
    'Disputes are moving and utilization is dropping. These cards fit a file that is actively recovering.',
  graduating:
    'Clean reports are landing. These are the first plain unsecured cards worth looking at — no deposit games, low or no annual fee.',
};

/**
 * Card offers catalog — docs/CARD_OFFERS_SPEC.md. Renders only compliance-
 * reviewed offers (the catalog layer enforces this structurally). Until the
 * Bankrate approval lands and offers are verified, this page intentionally
 * shows the coming-soon state rather than fake inventory.
 */
export default function CardsPage() {
  const offers = getApprovedOffers();

  return (
    <main className="min-h-screen bg-white dark:bg-zinc-950">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Link href="/" className="text-sm text-zinc-400 hover:text-zinc-600 inline-block mb-8">
          ← Settle In Peace
        </Link>
        <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">Credit cards</p>
        <h1 className="mt-3 text-4xl font-bold text-black dark:text-white leading-tight">
          The right card for where you are right now.
        </h1>
        <p className="mt-4 text-zinc-600 dark:text-zinc-400">
          A card that reports to all three bureaus is one of the strongest rebuild tools there is —
          but only if it matches your stage. Apply for the wrong tier too early and the hard inquiry
          costs you for nothing. These picks are grouped by rebuild stage, not by what pays us.
        </p>

        <AffiliateDisclosure className="mt-4" />

        {offers.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-8">
            <h2 className="font-bold text-black dark:text-white text-lg">Picks are being finalized</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              We&apos;re setting up direct relationships with card issuers so the terms you see here
              come straight from the source. Check back soon — meanwhile, the education series covers
              how to pick a rebuild card yourself.
            </p>
            <Link href="/debt-playbook" className="mt-4 inline-block text-blue-600 hover:underline text-sm font-semibold">
              Read The Credit Playbook →
            </Link>
          </div>
        ) : (
          STAGE_ORDER.map((stage) => {
            const stageOffers = offers.filter((o) => o.stages.includes(stage));
            if (stageOffers.length === 0) return null;
            return (
              <section key={stage} className="mt-12">
                <h2 className="text-2xl font-bold text-black dark:text-white">{STAGE_LABELS[stage]}</h2>
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{STAGE_COPY[stage]}</p>
                <div className="mt-6 space-y-4">
                  {stageOffers.map((o) => (
                    <div
                      key={o.offerId}
                      className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-6"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="font-bold text-black dark:text-white">{o.name}</h3>
                          <p className="text-xs text-zinc-500">{o.issuer}</p>
                        </div>
                        <a
                          href={o.applyUrl}
                          target="_blank"
                          rel="sponsored nofollow noopener"
                          className="shrink-0 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                          Apply →
                        </a>
                      </div>
                      <div
                        className="mt-3 text-sm text-zinc-600 dark:text-zinc-400"
                        dangerouslySetInnerHTML={{ __html: o.termsHtml }}
                      />
                      <AffiliateDisclosure className="mt-3" />
                    </div>
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
