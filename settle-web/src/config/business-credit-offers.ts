import type { PartnerOffer } from './partner-offers';

/**
 * Business credit & funding offers shown on /business-credit.
 * Links route through /out/:id for click logging and keep
 * rel="sponsored nofollow noopener" (FTC).
 *
 * NOTE on `url`: affiliate accounts for these programs are pending owner
 * signup (see docs/AFFILIATE_PROGRAMS.md — Impact/FlexOffers/Awin/
 * PartnerStack). Until tracking links exist, each `url` is the partner's
 * public landing page — swap to the tracked link in place once issued,
 * no page changes needed.
 */
export const BUSINESS_CREDIT_OFFERS: PartnerOffer[] = [
  {
    id: 'nav',
    name: 'Nav',
    vertical: 'business',
    tag: 'Business Credit',
    blurb:
      'Nav puts your business and personal credit data in one dashboard and matches your business to credit cards and financing based on its profile.',
    cta: 'See Business Matches',
    url: 'https://www.nav.com/',
    providerLine:
      'Nav is an independent company — Settle In Peace does not issue credit or make lending decisions.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Eligibility, pricing, and terms are set by Nav and its partners — check their site for current details.',
  },
  {
    id: 'revenued',
    name: 'Revenued',
    vertical: 'business',
    tag: 'Business Card + Flex Line',
    blurb:
      'A business card and flexible spending line designed for small businesses — built for owners whose personal credit is still recovering.',
    cta: 'Learn About Revenued',
    url: 'https://www.revenued.com/',
    providerLine:
      'Revenued is an independent company — Settle In Peace does not issue credit or make lending decisions.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Eligibility and terms are determined by Revenued.',
  },
  {
    id: 'credit-suite',
    name: 'Credit Suite',
    vertical: 'business',
    tag: 'Business Credit Builder',
    blurb:
      'A step-by-step system for establishing business credit under your EIN — vendor accounts, credit tiers, and financing-readiness steps.',
    cta: 'Explore Credit Suite',
    url: 'https://www.creditsuite.com/',
    providerLine:
      'Credit Suite is an independent company — Settle In Peace does not provide credit-building services.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Pricing and program terms are set by Credit Suite.',
  },
  {
    id: 'capital-on-tap',
    name: 'Capital on Tap',
    vertical: 'business',
    tag: 'Business Credit Card',
    blurb:
      'A business credit card for LLCs and corporations — cashback on card spending with a no-annual-fee standard tier.',
    cta: 'See the Card',
    url: 'https://www.capitalontap.com/',
    providerLine:
      'Capital on Tap is an independent issuer — Settle In Peace does not issue credit or make lending decisions.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Rates, fees, and eligibility are set by Capital on Tap.',
  },
  {
    id: 'bluevine',
    name: 'Bluevine',
    vertical: 'business',
    tag: 'Business Banking + Credit',
    blurb:
      'Business checking with an optional line of credit — banking and access to credit in one account for small businesses.',
    cta: 'Check Out Bluevine',
    url: 'https://www.bluevine.com/',
    providerLine:
      'Bluevine is an independent company — Settle In Peace does not issue credit or make lending decisions.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Terms and eligibility are set by Bluevine.',
  },
  {
    id: 'lendio',
    name: 'Lendio',
    vertical: 'business',
    tag: 'Business Funding Marketplace',
    blurb:
      'One application, multiple funding offers — term loans, lines of credit, and other financing types from Lendio’s lender network.',
    cta: 'Compare Funding Offers',
    url: 'https://www.lendio.com/',
    providerLine:
      'Lendio is an independent marketplace — Settle In Peace does not issue credit or make lending decisions.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Offers, terms, and approvals come from Lendio’s lending partners.',
  },
  {
    id: 'bill-spend-expense',
    name: 'BILL Spend & Expense',
    vertical: 'business',
    tag: 'Corporate Card + Expense',
    blurb:
      'A combined corporate card and expense-management platform (formerly Divvy) — budgets, spending controls, and card issuance for teams.',
    cta: 'See BILL Spend & Expense',
    url: 'https://www.bill.com/product/spend-expense/',
    providerLine:
      'BILL is an independent company — Settle In Peace does not issue credit or make lending decisions.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Eligibility and terms are set by BILL.',
  },
  {
    id: 'founderscard',
    name: 'Founderscard',
    vertical: 'business',
    tag: 'Founder Membership',
    blurb:
      'A membership community for entrepreneurs — travel, business, and lifestyle perks. A membership, not a credit product.',
    cta: 'See Membership',
    url: 'https://founderscard.com/',
    providerLine:
      'Founderscard is an independent company — membership benefits are provided by Founderscard.',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you sign up through this partner link. Membership pricing and benefits are set by Founderscard.',
  },
];
