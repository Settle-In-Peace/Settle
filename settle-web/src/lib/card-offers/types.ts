/**
 * Card offers module — types. See docs/CARD_OFFERS_SPEC.md for the legal frame.
 * Hard rule: an offer may not render unless complianceReviewedAt is set —
 * meaning an agent verified the terms copy against the network's own source.
 */
export type RebuildStage = 'starting' | 'mid-rebuild' | 'graduating';

export interface CardOffer {
  offerId: string;
  network: 'bankrate' | 'awin' | 'direct';
  name: string;
  issuer: string;
  stages: RebuildStage[];
  /** Network-provided compliant creative only — never freelanced terms. */
  termsHtml: string;
  /** One-line factual summary copied verbatim from network source. */
  summary: string;
  applyUrl: string;
  active: boolean;
  /** ISO date an agent verified terms against the network source. */
  complianceReviewedAt?: string;
}
