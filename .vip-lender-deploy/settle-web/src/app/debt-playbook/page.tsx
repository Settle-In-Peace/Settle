import type { Metadata } from 'next';
import DebtPlaybookClient from './DebtPlaybookClient';

export const metadata: Metadata = {
  title: 'Free Debt Relief Playbook — 7 Options, Real Costs, Traps to Avoid | Settle In Peace',
  description:
    'Free PDF: all 7 legitimate debt-relief options — avalanche, balance transfers, consolidation, DMPs, settlement, bankruptcy — with real costs, a decision grid, and the red flags of a scam.',
  alternates: { canonical: '/debt-playbook' },
  openGraph: {
    title: 'The Debt Relief Playbook — Free PDF | Settle In Peace',
    description:
      '7 real options for $10,000+ in unsecured debt — what they cost, who they fit, and the traps to avoid. Free PDF download.',
    type: 'website',
    images: ['/og-image.png'],
  },
};

export default function DebtPlaybookPage() {
  return (
    <div className="min-h-screen bg-white dark:bg-black">
      {/* Hero */}
      <section className="bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <p className="text-sm text-blue-200 font-semibold uppercase tracking-wide mb-3">
            Free PDF — No credit check
          </p>
          <h1 className="text-4xl sm:text-5xl font-black leading-tight mb-4">
            The Debt Relief Playbook
          </h1>
          <p className="text-xl text-blue-100 max-w-2xl leading-relaxed">
            Every option has a price — in dollars, credit score, time, or risk.
            This guide lays out all seven legitimate paths, what each one
            actually costs, and the five lines that mean you're talking to a
            scammer.
          </p>
        </div>
      </section>

      <DebtPlaybookClient />
    </div>
  );
}
