/**
 * Affiliate partner offers shown on the compare marketplace.
 * Links are tracked via our affiliate program accounts:
 *  - CuraDebt: partner portal PPL campaign link (campaign.php/2/SETTLE/0) — $60/accepted $15k+ PPL lead per signed IO v5
 *  - Community Tax: Awin (publisher 3120855) — from $100/sale
 *  - SmartCredit: ConsumerDirect partner (PID 57216) — monthly commissions
 * Every outbound link must keep rel="sponsored nofollow noopener" (FTC).
 */
export interface PartnerOffer {
  id: string;
  name: string;
  vertical: 'debt' | 'tax' | 'credit' | 'business';
  tag: string;
  blurb: string;
  cta: string;
  url: string;
  /** Required by the partner: identifies who actually provides the service. */
  providerLine?: string;
  /** Required by the partner: eligibility/terms disclaimer next to the widget. */
  disclaimer?: string;
}

export const PARTNER_OFFERS: PartnerOffer[] = [
  {
    id: 'curadebt',
    name: 'CuraDebt',
    vertical: 'debt',
    tag: 'Debt Relief',
    blurb:
      'Free, no-obligation evaluation for consumers carrying $15,000+ in unsecured debt — debt amount is only one factor and does not determine qualification. Talk through your options with a debt relief specialist and decide your next step.',
    cta: 'Explore Options',
    url: 'https://lp.curadebt.com/partner/campaign.php/2/SETTLE/0',
    providerLine:
      'CuraDebt connects consumers with independent debt relief providers. Settle In Peace is a comparison marketplace — not a debt relief provider.',
    // Verbatim disclosure mandated by CuraDebt partner team (creative #177 decision, 2026-10-16;
    // provider line + $15k minimum corrected per partner compliance review of ad #356, 2026-12-06).
    disclaimer:
      'Disclosure: Settle In Peace is an affiliate of CuraDebt and may be compensated for referrals. CuraDebt connects consumers with independent debt relief providers. Results not guaranteed. Not all consumers qualify, and not all debts are eligible. Creditors are not required to agree to settlements. Debt relief services may adversely affect your creditworthiness.',
  },
  {
    id: 'community-tax',
    name: 'Community Tax',
    vertical: 'tax',
    tag: 'Tax Relief',
    blurb:
      'Behind on IRS or state taxes? Review resolution options for $10,000+ in tax debt with Community Tax.',
    cta: 'See Tax Relief Options',
    url: 'https://www.awin1.com/awclick.php?mid=130537&id=3120855',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you click or enroll through this partner link. Community Tax provides the tax-resolution service; eligibility, pricing, and results are determined by the provider.',
  },
  {
    id: 'smartcredit',
    name: 'SmartCredit',
    vertical: 'credit',
    tag: 'Credit Monitoring',
    blurb:
      'Track your credit score and monitor changes while you work through a debt relief plan.',
    cta: 'Check My Score',
    url: 'https://www.smartcredit.com/join/?pid=57216',
    disclaimer:
      'Disclosure: Settle In Peace may be compensated if you click or enroll through this partner link. SmartCredit provides the credit-monitoring service; pricing, terms, and cancellation are controlled by SmartCredit.',
  },
];
