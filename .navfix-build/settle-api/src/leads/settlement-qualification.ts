/**
 * Settlement-affiliate lead qualification.
 *
 * Encodes the published lead-validity rules of major debt-settlement
 * affiliate programs (National Debt Relief's verified ShareASale/Awin terms):
 *  - >= $10,000 unsecured debt
 *  - valid phone (they must be able to contact the lead)
 *  - consumer outside excluded states (OR, VT, WV — and CT per NDR's site)
 *
 * A lead failing these rules cannot be sold as a valid settlement lead —
 * sending one anyway burns affiliate credibility and voids the payout.
 * See docs/PARTNER_APPLICATIONS.md for the sourced rules.
 */

export const SETTLEMENT_MIN_UNSECURED_DEBT = 10_000;
export const SETTLEMENT_EXCLUDED_STATES = ['OR', 'VT', 'WV', 'CT'];

export interface SettlementQualification {
  qualified: boolean;
  debtOk: boolean;
  phoneOk: boolean;
  stateOk: boolean;
}

export function qualifyForSettlementAffiliate(data: {
  totalDebt?: number | string | null;
  phone?: string | null;
  state?: string | null;
}): SettlementQualification {
  const debt = Number(data.totalDebt) || 0;
  const debtOk = debt >= SETTLEMENT_MIN_UNSECURED_DEBT;

  const digits = String(data.phone ?? '').replace(/\D/g, '');
  const phoneOk = digits.length >= 10;

  const state = String(data.state ?? '').trim().toUpperCase();
  const stateOk = state.length > 0 && !SETTLEMENT_EXCLUDED_STATES.includes(state);

  return { qualified: debtOk && phoneOk && stateOk, debtOk, phoneOk, stateOk };
}

/** Numeric form for storage in Lead.mlFactors (Record<string, number>). */
export function settlementQualificationFactors(q: SettlementQualification): Record<string, number> {
  return {
    settleQualified: q.qualified ? 1 : 0,
    settleDebtOk: q.debtOk ? 1 : 0,
    settlePhoneOk: q.phoneOk ? 1 : 0,
    settleStateOk: q.stateOk ? 1 : 0,
  };
}
