import { Injectable, Logger } from '@nestjs/common';

const API_BASE =
  'https://www.consumerfinance.gov/data-research/consumer-complaints/search/api/v1/';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;

export interface CfpbCompanyStats {
  company: string;
  matchedName: string | null;
  totalComplaints: number;
  timelyResponsePct: number | null;
  reliefPct: number | null;
  topIssues: string[];
  creditReportingComplaints: number;
  fetchedAt: string;
  source: 'cfpb-public-complaint-database';
}

/**
 * Canonical-name candidates for exact keyword matching — the CFPB indexes
 * legal entity names, not brand names, so 'Midland Credit' matches nothing
 * without translation. Ordered most-likely first.
 */
const COMPANY_ALIASES: Record<string, string[]> = {
  midland: ['MIDLAND CREDIT MANAGEMENT, INC.', 'MIDLAND FUNDING LLC'],
  'midland credit': ['MIDLAND CREDIT MANAGEMENT, INC.', 'MIDLAND FUNDING LLC'],
  equifax: ['EQUIFAX, INC.'],
  experian: ['Experian Information Solutions Inc.'],
  transunion: ['TRANSUNION INTERMEDIATE HOLDINGS, INC.'],
  'bank of america': ['BANK OF AMERICA, NATIONAL ASSOCIATION'],
  'capital one': ['CAPITAL ONE FINANCIAL CORPORATION'],
  jpmcb: ['JPMorgan Chase & Co.'],
  'jpmcb card': ['JPMorgan Chase & Co.'],
  chase: ['JPMorgan Chase & Co.'],
  'american express': ['AMERICAN EXPRESS COMPANY'],
  amex: ['AMERICAN EXPRESS COMPANY'],
  citicards: ['CITIBANK, N.A.'],
  citi: ['CITIBANK, N.A.'],
  barclays: ['Barclays PLC'],
  synchrony: ['SYNCHRONY FINANCIAL'],
  syncb: ['SYNCHRONY FINANCIAL'],
  discover: ['DISCOVER BANK'],
  'navy federal': ['NAVY FEDERAL CREDIT UNION'],
  'td bank': ['TD BANK, N.A.'],
};

function normalizeKey(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ');
}

@Injectable()
export class CfpbService {
  private readonly logger = new Logger(CfpbService.name);
  private readonly cache = new Map<string, { at: number; data: CfpbCompanyStats }>();

  /** Upstream reachability + a live sample count. Public health probe. */
  async status() {
    const started = Date.now();
    try {
      const res = await this.query({ size: '1' });
      const total = res?.hits?.total?.value ?? null;
      return {
        ok: total != null,
        upstream: 'consumerfinance.gov complaint database',
        totalComplaintsInDatabase: total,
        latencyMs: Date.now() - started,
        note: 'Read-only public complaint data. Complaint FILING is not part of any public CFPB API — consumers file at consumerfinance.gov/complaint.',
      };
    } catch (err) {
      return { ok: false, error: (err as Error).message, latencyMs: Date.now() - started };
    }
  }

  async companyStats(rawCompany: string): Promise<CfpbCompanyStats> {
    const key = normalizeKey(rawCompany || '');
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.data;

    const candidates = this.candidatesFor(rawCompany);
    let matchedName: string | null = null;
    let total = 0;

    for (const candidate of candidates) {
      try {
        const res = await this.query({ size: '0', company: candidate });
        const count = res?.hits?.total?.value ?? 0;
        if (count > 0) {
          matchedName = candidate;
          total = count;
          break;
        }
      } catch (err) {
        this.logger.warn(`cfpb company probe failed for "${candidate}": ${(err as Error).message}`);
      }
    }

    const stats: CfpbCompanyStats = {
      company: rawCompany,
      matchedName,
      totalComplaints: total,
      timelyResponsePct: null,
      reliefPct: null,
      topIssues: [],
      creditReportingComplaints: 0,
      fetchedAt: new Date().toISOString(),
      source: 'cfpb-public-complaint-database',
    };

    if (matchedName) {
      // Sample recent complaints for issue mix, response timeliness, relief outcomes.
      try {
        const res = await this.query({ size: '100', company: matchedName });
        const hits: Array<{ _source?: Record<string, string> }> = res?.hits?.hits ?? [];
        if (hits.length) {
          const issues = new Map<string, number>();
          let timely = 0;
          let relief = 0;
          let creditReporting = 0;
          for (const h of hits) {
            const s = h._source ?? {};
            if (s.issue) issues.set(s.issue, (issues.get(s.issue) ?? 0) + 1);
            if (s.timely === 'Yes') timely += 1;
            if (/relief/i.test(s.company_response ?? '')) relief += 1;
            if (/credit reporting/i.test(s.product ?? '')) creditReporting += 1;
          }
          stats.timelyResponsePct = Math.round((timely / hits.length) * 100);
          stats.reliefPct = Math.round((relief / hits.length) * 100);
          stats.creditReportingComplaints = creditReporting;
          stats.topIssues = [...issues.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([issue]) => issue);
        }
      } catch (err) {
        this.logger.warn(`cfpb sample probe failed: ${(err as Error).message}`);
      }
    }

    this.cache.set(key, { at: Date.now(), data: stats });
    return stats;
  }

  private candidatesFor(rawCompany: string): string[] {
    const key = normalizeKey(rawCompany);
    const out: string[] = [];
    for (const [alias, canonicals] of Object.entries(COMPANY_ALIASES)) {
      if (key.includes(alias)) out.push(...canonicals);
    }
    // Generic fallbacks: uppercased legal-suffix variants of the raw name.
    const upper = rawCompany.trim().toUpperCase();
    out.push(upper, `${upper}, INC.`, upper.replace(/\.,/g, ','));
    return [...new Set(out)];
  }

  private async query(params: Record<string, string>): Promise<any> {
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${API_BASE}?${qs}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'SettleInPeace/1.0 (consumer advocacy software)' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`cfpb upstream ${res.status}`);
    return res.json();
  }
}
