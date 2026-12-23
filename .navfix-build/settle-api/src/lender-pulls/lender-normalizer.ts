/**
 * Lender normalization — maps the messy strings printed on credit-report
 * inquiries ("JPMCB CARD SERVICES", "AMEX/DSNB", "CAPITAL ONE NA") to canonical
 * lender slugs. This is the highest-leverage file in the product: every
 * unmapped string is invisible data. Patterns are matched case-insensitively
 * against the start of the uppercased raw string unless anchored otherwise.
 * Order matters — first match wins, so specific patterns precede generic ones.
 */

export interface CanonicalLender {
  key: string;
  displayName: string;
  type: 'credit_card' | 'auto' | 'mortgage' | 'personal_loan' | 'bank' | 'credit_union' | 'fintech';
  patterns: RegExp[];
}

const re = (pattern: string) => new RegExp(pattern, 'i');

export const CANONICAL_LENDERS: CanonicalLender[] = [
  // ── Major card issuers ──────────────────────────────────────────────
  { key: 'jpmorgan-chase', displayName: 'Chase (JPMorgan)', type: 'credit_card', patterns: [re('^JPMCB'), re('^CHASE'), re('JPMORGAN')] },
  { key: 'american-express', displayName: 'American Express', type: 'credit_card', patterns: [re('^AMEX'), re('AMERICAN EXPRESS')] },
  { key: 'capital-one', displayName: 'Capital One', type: 'credit_card', patterns: [re('^CAPITAL ONE'), re('^CAP ONE'), re('^CAPONE'), re('^COAF')] },
  { key: 'citi', displayName: 'Citi', type: 'credit_card', patterns: [re('^CITICARDS'), re('^CITI BANK'), re('^CITIBANK'), re('^CBNA'), re('^CITI(?!ZENS)')] },
  { key: 'discover', displayName: 'Discover', type: 'credit_card', patterns: [re('^DISCOVER')] },
  { key: 'synchrony', displayName: 'Synchrony Bank', type: 'credit_card', patterns: [re('^SYNCB'), re('SYNCHRONY'), re('^GEMB'), re('^GE CAPITAL')] },
  { key: 'comenity', displayName: 'Comenity Bank', type: 'credit_card', patterns: [re('^COMENITY'), re('^COM BANK'), re('^COMENITYCAP')] },
  { key: 'wells-fargo', displayName: 'Wells Fargo', type: 'bank', patterns: [re('^WELLS FARGO'), re('^WF '), re('^WFBNA')] },
  { key: 'bank-of-america', displayName: 'Bank of America', type: 'bank', patterns: [re('^BANK OF AMERICA'), re('^BANA'), re('^BOFA'), re('^BOA ')] },
  { key: 'us-bank', displayName: 'U.S. Bank', type: 'bank', patterns: [re('^US BANK'), re('^U\\.?S\\.? BANK'), re('^USBANK')] },
  { key: 'barclays', displayName: 'Barclays', type: 'credit_card', patterns: [re('^BARCLAYS')] },
  { key: 'td-bank', displayName: 'TD Bank', type: 'bank', patterns: [re('^TD BANK'), re('^TDBANK')] },
  { key: 'goldman-sachs', displayName: 'Goldman Sachs (Apple Card)', type: 'credit_card', patterns: [re('^GS BANK'), re('GOLDMAN SACHS'), re('APPLE CARD')] },
  { key: 'pnc', displayName: 'PNC Bank', type: 'bank', patterns: [re('^PNC')] },
  { key: 'truist', displayName: 'Truist', type: 'bank', patterns: [re('^TRUIST'), re('^BB&T'), re('^SUNTRUST')] },
  { key: 'regions', displayName: 'Regions Bank', type: 'bank', patterns: [re('^REGIONS')] },
  { key: 'fifth-third', displayName: 'Fifth Third Bank', type: 'bank', patterns: [re('^FIFTH THIRD'), re('^5/3')] },
  { key: 'keybank', displayName: 'KeyBank', type: 'bank', patterns: [re('^KEYBANK'), re('^KEY BANK')] },
  { key: 'citizens', displayName: 'Citizens Bank', type: 'bank', patterns: [re('^CITIZENS')] },
  { key: 'huntington', displayName: 'Huntington Bank', type: 'bank', patterns: [re('^HUNTINGTON')] },
  { key: 'bmo', displayName: 'BMO', type: 'bank', patterns: [re('^BMO')] },
  { key: 'ally', displayName: 'Ally Financial', type: 'bank', patterns: [re('^ALLY')] },
  { key: 'navy-federal', displayName: 'Navy Federal Credit Union', type: 'credit_union', patterns: [re('^NAVY FEDERAL'), re('^NFCU')] },
  { key: 'penfed', displayName: 'PenFed Credit Union', type: 'credit_union', patterns: [re('^PENFED'), re('PENTAGON FEDERAL')] },
  { key: 'usaa', displayName: 'USAA', type: 'bank', patterns: [re('^USAA')] },
  { key: 'credit-one', displayName: 'Credit One Bank', type: 'credit_card', patterns: [re('^CREDIT ONE')] },
  { key: 'first-premier', displayName: 'First Premier Bank', type: 'credit_card', patterns: [re('^FIRST PREMIER'), re('^1ST PREMIER')] },
  { key: 'merrick', displayName: 'Merrick Bank', type: 'credit_card', patterns: [re('^MERRICK')] },
  { key: 'mission-lane', displayName: 'Mission Lane', type: 'credit_card', patterns: [re('MISSION LANE'), re('^TAB/MISSION')] },
  { key: 'avant', displayName: 'Avant', type: 'credit_card', patterns: [re('^AVANT')] },
  { key: 'petal', displayName: 'Petal', type: 'credit_card', patterns: [re('^PETAL'), re('WEBBANK.*PETAL')] },
  { key: 'bread-financial', displayName: 'Bread Financial (Comenity spinoff)', type: 'credit_card', patterns: [re('^BREAD FIN'), re('^BFCOM')] },
  { key: 'webbank', displayName: 'WebBank', type: 'credit_card', patterns: [re('^WEBBANK')] },
  { key: 'celtic-bank', displayName: 'Celtic Bank', type: 'credit_card', patterns: [re('^CELTIC')] },
  { key: 'first-progress', displayName: 'First Progress', type: 'credit_card', patterns: [re('^FIRST PROGRESS')] },
  { key: 'opensky', displayName: 'OpenSky', type: 'credit_card', patterns: [re('^OPENSKY')] },
  { key: 'surge', displayName: 'Surge (Continental Finance)', type: 'credit_card', patterns: [re('^SURGE'), re('CONTINENTAL FINANCE'), re('^CFBNA')] },
  { key: 'milestone', displayName: 'Milestone (Concora)', type: 'credit_card', patterns: [re('^MILESTONE'), re('CONCORA')] },
  { key: 'destiny', displayName: 'Destiny Card', type: 'credit_card', patterns: [re('^DESTINY')] },
  { key: 'indigo', displayName: 'Indigo Card', type: 'credit_card', patterns: [re('^INDIGO')] },
  { key: 'reflex', displayName: 'Reflex Card', type: 'credit_card', patterns: [re('^REFLEX')] },
  { key: 'fit', displayName: 'FIT Card', type: 'credit_card', patterns: [re('^FIT CARD'), re('^FITMASTERCARD')] },
  { key: 'chime', displayName: 'Chime', type: 'fintech', patterns: [re('^CHIME')] },
  { key: 'current', displayName: 'Current', type: 'fintech', patterns: [re('^CURRENT INC'), re('^CURRENT FIN')] },
  { key: 'sofi', displayName: 'SoFi', type: 'fintech', patterns: [re('^SOFI')] },
  { key: 'marcus', displayName: 'Marcus by Goldman Sachs', type: 'personal_loan', patterns: [re('^MARCUS')] },
  { key: 'upgrade', displayName: 'Upgrade', type: 'personal_loan', patterns: [re('^UPGRADE')] },
  { key: 'prosper', displayName: 'Prosper', type: 'personal_loan', patterns: [re('^PROSPER')] },
  { key: 'lendingclub', displayName: 'LendingClub', type: 'personal_loan', patterns: [re('LENDINGCLUB'), re('LENDING CLUB')] },
  { key: 'lightstream', displayName: 'LightStream', type: 'personal_loan', patterns: [re('^LIGHTSTREAM')] },
  { key: 'bestegg', displayName: 'Best Egg', type: 'personal_loan', patterns: [re('^BEST EGG')] },
  { key: 'onemain', displayName: 'OneMain Financial', type: 'personal_loan', patterns: [re('ONEMAIN'), re('ONE MAIN')] },
  { key: 'avant-credit', displayName: 'Avant Credit', type: 'personal_loan', patterns: [re('^AVANTCREDIT')] },
  { key: 'opportun', displayName: 'Oportun', type: 'personal_loan', patterns: [re('^OPORTUN')] },
  { key: 'netcredit', displayName: 'NetCredit', type: 'personal_loan', patterns: [re('^NETCREDIT')] },
  { key: 'possible-finance', displayName: 'Possible Finance', type: 'personal_loan', patterns: [re('^POSSIBLE FIN')] },
  // ── Auto lenders ─────────────────────────────────────────────────────
  { key: 'toyota-financial', displayName: 'Toyota Financial Services', type: 'auto', patterns: [re('^TOYOTA')] },
  { key: 'honda-financial', displayName: 'Honda Financial Services', type: 'auto', patterns: [re('^HONDA')] },
  { key: 'gm-financial', displayName: 'GM Financial', type: 'auto', patterns: [re('^GM ?FIN'), re('^AMERICREDIT')] },
  { key: 'ford-credit', displayName: 'Ford Motor Credit', type: 'auto', patterns: [re('^FORD'), re('^FMC ')] },
  { key: 'nissan-motor', displayName: 'Nissan Motor Acceptance', type: 'auto', patterns: [re('^NISSAN'), re('^NMAC')] },
  { key: 'hyundai-motor', displayName: 'Hyundai Motor Finance', type: 'auto', patterns: [re('^HYUNDAI'), re('^HMF')] },
  { key: 'kia-finance', displayName: 'Kia Finance', type: 'auto', patterns: [re('^KIA')] },
  { key: 'vw-credit', displayName: 'VW Credit', type: 'auto', patterns: [re('^VW CREDIT'), re('VOLKSWAGEN')] },
  { key: 'bmw-financial', displayName: 'BMW Financial Services', type: 'auto', patterns: [re('^BMW')] },
  { key: 'mercedes-benz', displayName: 'Mercedes-Benz Financial', type: 'auto', patterns: [re('^MERCEDES'), re('^MBFS')] },
  { key: 'chrysler-capital', displayName: 'Chrysler Capital', type: 'auto', patterns: [re('^CHRYSLER')] },
  { key: 'santander', displayName: 'Santander Consumer USA', type: 'auto', patterns: [re('^SANTANDER')] },
  { key: 'exeter', displayName: 'Exeter Finance', type: 'auto', patterns: [re('^EXETER')] },
  { key: 'westlake', displayName: 'Westlake Financial', type: 'auto', patterns: [re('^WESTLAKE')] },
  { key: 'credit-acceptance', displayName: 'Credit Acceptance Corp', type: 'auto', patterns: [re('^CREDIT ACCEPTANCE')] },
  { key: 'carmax', displayName: 'CarMax Auto Finance', type: 'auto', patterns: [re('^CARMAX')] },
  { key: 'capital-one-auto', displayName: 'Capital One Auto Finance', type: 'auto', patterns: [re('^COAF'), re('CAPITAL ONE AUTO')] },
  { key: 'cps', displayName: 'Consumer Portfolio Services', type: 'auto', patterns: [re('^CPS INC'), re('CONSUMER PORTFOLIO')] },
  { key: 'global-lending', displayName: 'Global Lending Services', type: 'auto', patterns: [re('^GLOBAL LENDING')] },
  { key: 'prestige-financial', displayName: 'Prestige Financial', type: 'auto', patterns: [re('^PRESTIGE FIN')] },
  // ── Mortgage lenders ─────────────────────────────────────────────────
  { key: 'rocket-mortgage', displayName: 'Rocket Mortgage', type: 'mortgage', patterns: [re('^ROCKET'), re('QUICKEN')] },
  { key: 'loandepot', displayName: 'loanDepot', type: 'mortgage', patterns: [re('^LOANDEPOT'), re('LOAN DEPOT')] },
  { key: 'mr-cooper', displayName: 'Mr. Cooper (Nationstar)', type: 'mortgage', patterns: [re('^MR COOPER'), re('NATIONSTAR')] },
  { key: 'pennymac', displayName: 'PennyMac', type: 'mortgage', patterns: [re('^PENNYMAC')] },
  { key: 'uwm', displayName: 'United Wholesale Mortgage', type: 'mortgage', patterns: [re('^UWM'), re('UNITED WHOLESALE')] },
  { key: 'freedom-mortgage', displayName: 'Freedom Mortgage', type: 'mortgage', patterns: [re('^FREEDOM MORTGAGE')] },
  { key: 'carrington', displayName: 'Carrington Mortgage', type: 'mortgage', patterns: [re('^CARRINGTON')] },
  { key: 'newrez', displayName: 'NewRez (Shellpoint)', type: 'mortgage', patterns: [re('^NEWREZ'), re('SHELLPOINT')] },
  { key: 'ditech', displayName: 'Ditech', type: 'mortgage', patterns: [re('^DITECH')] },
  { key: 'guild-mortgage', displayName: 'Guild Mortgage', type: 'mortgage', patterns: [re('^GUILD')] },
  // ── Retail / co-branded (mostly Synchrony/Comenity but consumers search the brand) ──
  { key: 'amazon-store-card', displayName: 'Amazon Store Card (Synchrony)', type: 'credit_card', patterns: [re('^SYNCB/AMAZON'), re('AMAZON.*SYNCB')] },
  { key: 'paypal-credit', displayName: 'PayPal Credit (Synchrony)', type: 'credit_card', patterns: [re('^SYNCB/PPC'), re('PAYPAL.*SYNCB'), re('^SYNCB/PAYPAL')] },
  { key: 'carecredit', displayName: 'CareCredit (Synchrony)', type: 'credit_card', patterns: [re('CARECREDIT'), re('CARE CREDIT')] },
];

const byKey = new Map(CANONICAL_LENDERS.map((l) => [l.key, l]));

/** Normalize a raw inquiry creditor string to a canonical lender, or null when unknown. */
export function normalizeLender(raw: string): CanonicalLender | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  for (const lender of CANONICAL_LENDERS) {
    if (lender.patterns.some((p) => p.test(cleaned))) return lender;
  }
  return null;
}

export function lenderByKey(key: string): CanonicalLender | null {
  return byKey.get(key) || null;
}

/** Slugify a raw creditor string as a fallback key for unmatched lenders —
 *  unmatched rows are still stored so coverage gaps become visible. */
export function fallbackKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'unknown';
}
