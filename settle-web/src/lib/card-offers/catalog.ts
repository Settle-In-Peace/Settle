import type { CardOffer, RebuildStage } from './types';
import catalogJson from '../../content/card-offers.json';

/**
 * Structural enforcement of the compliance gate (spec rule 2):
 * offers missing complianceReviewedAt are invisible no matter what
 * the JSON says — there is no code path that renders them.
 */
export function getApprovedOffers(): CardOffer[] {
  return (catalogJson as { offers: CardOffer[] }).offers.filter(
    (o) => o.active && typeof o.complianceReviewedAt === 'string' && o.complianceReviewedAt.length > 0,
  );
}

export function getOffersForStage(stage: RebuildStage): CardOffer[] {
  return getApprovedOffers().filter((o) => o.stages.includes(stage));
}

/**
 * v1 stage inference — deliberately simple rules over signals we already have.
 * Never infer or imply a score; the stage only selects which offer set is
 * suitable. Web-side inference is generic (no auth context yet); the in-app
 * surface will feed real dispute/utilization state in a later phase.
 */
export function inferStage(input: {
  hasPositiveHistory?: boolean;
  disputesCompleted?: number;
  utilizationPct?: number | null;
}): RebuildStage {
  const disputes = input.disputesCompleted ?? 0;
  const util = input.utilizationPct ?? null;
  if (disputes >= 2 && (util === null || util < 50) && input.hasPositiveHistory) return 'graduating';
  if (disputes >= 1 || (util !== null && util < 70)) return 'mid-rebuild';
  return 'starting';
}

export const STAGE_LABELS: Record<RebuildStage, string> = {
  starting: 'Starting out',
  'mid-rebuild': 'Mid-rebuild',
  graduating: 'Graduating',
};
