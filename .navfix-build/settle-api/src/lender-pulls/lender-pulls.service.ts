import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { LenderPullObservation } from './entities/lender-pull-observation.entity';
import { fallbackKey, lenderByKey, normalizeLender } from './lender-normalizer';

const BUREAUS = ['equifax', 'experian', 'transunion'] as const;
type Bureau = (typeof BUREAUS)[number];

function normalizeBureau(raw?: string | null): Bureau | null {
  const v = (raw || '').trim().toLowerCase();
  if (v.startsWith('equifax') || v === 'eq') return 'equifax';
  if (v.startsWith('experian') || v === 'ex') return 'experian';
  if (v.startsWith('transunion') || v === 'tu') return 'transunion';
  return null;
}

/**
 * Community-research baseline — published patterns (Doctor of Credit,
 * CreditBoards credit-pulls database consensus) seeded at LOW confidence so
 * early users get directional answers while verified report-import data
 * accumulates. state=null rows are national-level signal. These are
 * estimates, and the API labels them as such.
 */
const SEED: { key: string; bureau: Bureau; weight: number }[] = [
  { key: 'capital-one', bureau: 'experian', weight: 2 }, { key: 'capital-one', bureau: 'equifax', weight: 2 }, { key: 'capital-one', bureau: 'transunion', weight: 2 }, // documented: pulls all three
  { key: 'american-express', bureau: 'experian', weight: 3 },
  { key: 'jpmorgan-chase', bureau: 'experian', weight: 2 }, { key: 'jpmorgan-chase', bureau: 'transunion', weight: 1 },
  { key: 'citi', bureau: 'experian', weight: 2 }, { key: 'citi', bureau: 'equifax', weight: 1 },
  { key: 'discover', bureau: 'transunion', weight: 2 }, { key: 'discover', bureau: 'experian', weight: 1 },
  { key: 'synchrony', bureau: 'transunion', weight: 3 },
  { key: 'wells-fargo', bureau: 'experian', weight: 2 },
  { key: 'bank-of-america', bureau: 'experian', weight: 2 }, { key: 'bank-of-america', bureau: 'transunion', weight: 1 },
  { key: 'us-bank', bureau: 'transunion', weight: 2 }, { key: 'us-bank', bureau: 'experian', weight: 1 },
  { key: 'barclays', bureau: 'transunion', weight: 3 },
  { key: 'goldman-sachs', bureau: 'transunion', weight: 3 },
  { key: 'penfed', bureau: 'equifax', weight: 3 },
  { key: 'navy-federal', bureau: 'transunion', weight: 2 }, { key: 'navy-federal', bureau: 'equifax', weight: 1 },
  { key: 'credit-one', bureau: 'experian', weight: 2 },
  { key: 'comenity', bureau: 'equifax', weight: 1 }, { key: 'comenity', bureau: 'experian', weight: 1 }, { key: 'comenity', bureau: 'transunion', weight: 1 },
  { key: 'usaa', bureau: 'experian', weight: 2 },
  { key: 'td-bank', bureau: 'experian', weight: 2 },
  { key: 'pnc', bureau: 'experian', weight: 1 }, { key: 'pnc', bureau: 'transunion', weight: 1 },
  { key: 'truist', bureau: 'equifax', weight: 1 }, { key: 'truist', bureau: 'experian', weight: 1 },
  { key: 'ally', bureau: 'experian', weight: 2 },
  { key: 'sofi', bureau: 'experian', weight: 2 },
  { key: 'marcus', bureau: 'transunion', weight: 2 },
  { key: 'upgrade', bureau: 'experian', weight: 1 }, { key: 'upgrade', bureau: 'transunion', weight: 1 },
  { key: 'lendingclub', bureau: 'experian', weight: 1 }, { key: 'lendingclub', bureau: 'transunion', weight: 1 },
  { key: 'toyota-financial', bureau: 'experian', weight: 1 }, { key: 'toyota-financial', bureau: 'transunion', weight: 1 },
  { key: 'gm-financial', bureau: 'experian', weight: 1 }, { key: 'gm-financial', bureau: 'equifax', weight: 1 },
  { key: 'ford-credit', bureau: 'experian', weight: 1 }, { key: 'ford-credit', bureau: 'transunion', weight: 1 },
  { key: 'santander', bureau: 'experian', weight: 1 }, { key: 'santander', bureau: 'equifax', weight: 1 },
  { key: 'capital-one-auto', bureau: 'experian', weight: 1 }, { key: 'capital-one-auto', bureau: 'equifax', weight: 1 }, { key: 'capital-one-auto', bureau: 'transunion', weight: 1 },
  { key: 'rocket-mortgage', bureau: 'experian', weight: 1 }, { key: 'rocket-mortgage', bureau: 'equifax', weight: 1 }, { key: 'rocket-mortgage', bureau: 'transunion', weight: 1 },
];

@Injectable()
export class LenderPullsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(LenderPullsService.name);

  constructor(
    @InjectRepository(LenderPullObservation)
    private readonly obsRepo: Repository<LenderPullObservation>,
  ) {}

  async onApplicationBootstrap() {
    await this.seedIfEmpty().catch((err) => this.logger.warn(`lender-pull seed skipped: ${(err as Error).message}`));
  }

  /** Seed the community-research baseline once — idempotent via count check. */
  async seedIfEmpty() {
    const count = await this.obsRepo.count({ where: { source: 'seed' } });
    if (count > 0) return;
    const rows = SEED.flatMap((s) =>
      Array.from({ length: s.weight }, () =>
        this.obsRepo.create({
          creditorRaw: lenderByKey(s.key)?.displayName || s.key,
          creditorKey: s.key,
          bureau: s.bureau,
          state: undefined,
          inquiryDate: undefined,
          source: 'seed',
          confidence: 'low',
          provenanceHash: createHash('sha256').update(`seed|${s.key}|${s.bureau}|${Math.random()}`).digest('hex'),
        }),
      ),
    );
    await this.obsRepo.save(rows, { chunk: 100 });
    this.logger.log(`seeded ${rows.length} lender-pull baseline observations`);
  }

  /**
   * Extraction hook — pull hard inquiries out of an import's bureau_data and
   * record anonymized observations. Dedupes per import via provenance hash.
   * The consumer's state comes from the report's CURRENT address (best effort).
   */
  async recordInquiriesFromImport(importId: string, bureauData: Record<string, unknown>): Promise<number> {
    const inquiries = Array.isArray((bureauData as { inquiries?: unknown[] }).inquiries)
      ? ((bureauData as { inquiries: { creditor?: string; bureau?: string; date?: string }[] }).inquiries)
      : [];
    if (!inquiries.length) return 0;

    const addresses = (bureauData as { personalInfo?: { addresses?: { state?: string | null; current?: boolean | null }[] } }).personalInfo?.addresses || [];
    const currentState = (addresses.find((a) => a.current && a.state) || addresses.find((a) => a.state))?.state?.trim().toUpperCase() || undefined;

    let inserted = 0;
    for (const inq of inquiries) {
      const bureau = normalizeBureau(inq.bureau);
      const raw = (inq.creditor || '').trim();
      if (!bureau || !raw) continue;
      const lender = normalizeLender(raw);
      const creditorKey = lender?.key || fallbackKey(raw);
      const inquiryDate = /^\d{4}-\d{2}-\d{2}/.test(inq.date || '') ? (inq.date as string).slice(0, 10) : this.parseDateish(inq.date);
      const provenanceHash = createHash('sha256').update(`${importId}|${raw}|${bureau}|${inquiryDate || ''}`).digest('hex');
      try {
        await this.obsRepo.insert(
          this.obsRepo.create({
            creditorRaw: raw.slice(0, 255),
            creditorKey,
            bureau,
            state: currentState,
            inquiryDate,
            source: 'report_import',
            confidence: 'high',
            provenanceHash,
          }),
        );
        inserted++;
      } catch (err) {
        // Unique-violation on provenance hash = reprocessed import — skip silently.
        if (!/duplicate|unique/i.test((err as Error).message || '')) {
          this.logger.warn(`inquiry insert failed: ${(err as Error).message?.slice(0, 120)}`);
        }
      }
    }
    return inserted;
  }

  private parseDateish(raw?: string | null): string | undefined {
    if (!raw) return undefined;
    const m = raw.match(/(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
    if (!m) return undefined;
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${year}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }

  /**
   * Aggregate observations into a lookup answer. Recency-weighted (18-month
   * half-life — lender pull behavior drifts), state rows counted at full
   * weight, national rows at half when a state is specified. Report-import
   * rows count 3x seed rows: verified data outranks published heuristics.
   */
  async aggregate(creditorKey: string, state?: string) {
    const rows = await this.obsRepo.find({ where: { creditorKey } });
    const stateUp = (state || '').trim().toUpperCase() || null;
    const now = Date.now();
    const HALF_LIFE_MS = 18 * 30 * 24 * 3600 * 1000;

    const totals: Record<Bureau, number> = { equifax: 0, experian: 0, transunion: 0 };
    let samples = 0;
    let stateSamples = 0;
    let verifiedSamples = 0;
    let seedOnly = true;
    let latest: string | null = null;

    for (const row of rows) {
      if (stateUp && row.state && row.state !== stateUp) continue; // wrong state, no signal
      let w = 1;
      if (row.inquiryDate) {
        const age = now - new Date(row.inquiryDate).getTime();
        w *= Math.pow(0.5, Math.max(0, age) / HALF_LIFE_MS);
      } else {
        w *= 0.5;
      }
      if (stateUp && !row.state) w *= 0.5; // national row diluted when state asked
      if (row.source === 'report_import') { w *= 3; verifiedSamples++; seedOnly = false; }
      if (row.source === 'user_feedback') w *= 1.5;
      if (row.source === 'seed') w *= 0.6;
      totals[row.bureau] += w;
      samples++;
      if (stateUp && row.state === stateUp) stateSamples++;
      if (row.inquiryDate && (!latest || row.inquiryDate > latest)) latest = row.inquiryDate;
    }

    const totalWeight = totals.equifax + totals.experian + totals.transunion;
    const pulls = BUREAUS
      .map((bureau) => ({ bureau, share: totalWeight ? Math.round((totals[bureau] / totalWeight) * 100) : 0, weight: Math.round(totals[bureau] * 10) / 10 }))
      .filter((p) => p.share > 0)
      .sort((a, b) => b.share - a.share);

    const confidence =
      verifiedSamples >= 8 || (stateUp && stateSamples >= 5) ? 'high'
      : verifiedSamples >= 3 ? 'medium'
      : 'low';

    return {
      creditorKey,
      state: stateUp,
      pulls,
      primary: pulls[0]?.bureau || null,
      confidence,
      samples,
      stateSamples,
      verifiedSamples,
      seedOnly,
      lastObserved: latest,
    };
  }

  /** Directory of lenders with any data, for browse/SEO index pages. */
  async directory() {
    const rows: { creditor_key: string; n: string }[] = await this.obsRepo.query(
      `SELECT creditor_key, COUNT(*)::int AS n FROM lender_pull_observations GROUP BY creditor_key ORDER BY n DESC`,
    );
    return rows.map((r) => {
      const canonical = lenderByKey(r.creditor_key);
      return {
        key: r.creditor_key,
        displayName: canonical?.displayName || r.creditor_key,
        type: canonical?.type || 'bank',
        observations: Number(r.n),
        verified: false, // filled by caller if needed cheaply — avoid N+1
      };
    });
  }

  /**
   * Personalized lender matching (Dispute Pro). Ranks the consumer's three
   * bureau files using their latest imported report — scores where printed,
   * negative-account counts as tiebreak — then matches lenders whose observed
   * primary pull in the consumer's state is their STRONGEST bureau. This is
   * the paid tier's core value: the public pages say what lenders do; this
   * says what the consumer should do about it.
   */
  /** Bureau ranking extracted so re-match comparison can rank a prior import identically. */
  rankBureaus(bureauData: Record<string, unknown>) {
    const scores = (bureauData as { scores?: { equifax?: number | null; experian?: number | null; transunion?: number | null } }).scores || {};
    const summaries = (bureauData as { bureauSummaries?: Record<string, { negativeAccounts?: number | null }> }).bureauSummaries || {};
    return (['experian', 'equifax', 'transunion'] as const)
      .map((bureau) => ({
        bureau,
        score: scores[bureau] ?? null,
        negatives: summaries[bureau]?.negativeAccounts ?? null,
      }))
      .sort((a, b) => {
        // Higher score wins; missing score falls behind present ones. Tiebreak: fewer negatives.
        if (a.score != null && b.score != null && a.score !== b.score) return b.score - a.score;
        if (a.score != null && b.score == null) return -1;
        if (a.score == null && b.score != null) return 1;
        return (a.negatives ?? 99) - (b.negatives ?? 99);
      });
  }

  async personalized(bureauData: Record<string, unknown>, state?: string, previousBureauData?: Record<string, unknown> | null, previousImportDate?: Date | null) {
    const ranked = this.rankBureaus(bureauData);

    // Re-match signal: did the consumer's strongest file change since their
    // previous import? This is what converts matching from a one-time lookup
    // into a living feature — every re-import re-evaluates the strategy.
    let rematch: { changed: boolean; previousStrongest?: string; since?: string; scoreDeltas?: Record<string, number | null> } | null = null;
    if (previousBureauData) {
      const prevRanked = this.rankBureaus(previousBureauData);
      const prevStrongest = prevRanked[0]?.bureau;
      const curStrongest = ranked[0]?.bureau;
      const prevScores = (previousBureauData as { scores?: Record<string, number | null> }).scores || {};
      const curScores = (bureauData as { scores?: Record<string, number | null> }).scores || {};
      const scoreDeltas: Record<string, number | null> = {};
      for (const b of ['experian', 'equifax', 'transunion']) {
        scoreDeltas[b] = curScores[b] != null && prevScores[b] != null ? (curScores[b] as number) - (prevScores[b] as number) : null;
      }
      rematch = {
        changed: !!prevStrongest && !!curStrongest && prevStrongest !== curStrongest,
        previousStrongest: prevStrongest,
        since: previousImportDate ? previousImportDate.toISOString().slice(0, 10) : undefined,
        scoreDeltas,
      };
    }
    const strongest = ranked[0]?.bureau;
    if (!strongest) return { ranked, strongest: null, matches: [], avoid: [], state: state || null, timing: this.computeTiming(bureauData) };
    // Negative matching — the avoidance answer is the half nobody else gives:
    // lenders observed pulling the consumer's WEAKEST file, where a hard
    // inquiry is most likely wasted on a denial or worse terms.
    const weakest = ranked[ranked.length - 1]?.bureau;
    const distinctEnds = weakest && weakest !== strongest;

    // Lenders whose primary pull in the user's state is the strongest bureau.
    // Rows are observations; aggregate per lender using the same weighting.
    const keys = await this.obsRepo.query(
      `SELECT DISTINCT creditor_key FROM lender_pull_observations`,
    );
    type MatchRow = { creditorKey: string; displayName: string; type: string; primary: string; share: number; confidence: string; verifiedSamples: number };
    const matches: MatchRow[] = [];
    const avoid: MatchRow[] = [];
    for (const row of keys as { creditor_key: string }[]) {
      const agg = await this.aggregate(row.creditor_key, state);
      if (!agg.pulls.length) continue;
      const canonical = lenderByKey(row.creditor_key);
      const entry: MatchRow = {
        creditorKey: row.creditor_key,
        displayName: canonical?.displayName || row.creditor_key,
        type: canonical?.type || 'bank',
        primary: agg.primary,
        share: agg.pulls[0].share,
        confidence: agg.confidence,
        verifiedSamples: agg.verifiedSamples,
      };
      if (agg.primary === strongest) matches.push(entry);
      else if (distinctEnds && agg.primary === weakest) avoid.push(entry);
    }
    matches.sort((a, b) => b.verifiedSamples - a.verifiedSamples || b.share - a.share);
    avoid.sort((a, b) => b.verifiedSamples - a.verifiedSamples || b.share - a.share);
    return { ranked, strongest, weakest: distinctEnds ? weakest : null, matches, avoid, state: state || null, timing: this.computeTiming(bureauData), rematch };
  }

  /**
   * Application timing intelligence. Reads the imported report's hard-inquiry
   * list (MM/YYYY as printed) and computes what the consumer cannot see in a
   * raw report: when each inquiry stops affecting FICO scoring (12 months),
   * when it drops off the report entirely (24 months), whether NOW is a clean
   * or costly window to apply, and the rate-shopping dedupe window guidance.
   */
  private computeTiming(bureauData: Record<string, unknown>) {
    const raw = ((bureauData as { inquiries?: { creditor?: string | null; date?: string | null; bureau?: string | null; type?: string | null }[] }).inquiries) || [];
    const now = new Date();
    const parse = (d?: string | null): Date | null => {
      if (!d) return null;
      const m = d.trim().match(/^(\d{1,2})\/(\d{4})$/);
      if (m) return new Date(Date.UTC(+m[2], +m[1] - 1, 1));
      const iso = new Date(d);
      return isNaN(iso.getTime()) ? null : iso;
    };
    const addMonths = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
    const iso = (d: Date) => d.toISOString().slice(0, 10);

    const inquiries = raw
      .map((i) => {
        const pulled = parse(i.date);
        if (!pulled) return null;
        const stopsAffecting = addMonths(pulled, 12);
        const dropsOff = addMonths(pulled, 24);
        return {
          creditor: i.creditor || 'Unknown creditor',
          pulledDate: iso(pulled),
          bureau: (i.bureau || '').toLowerCase() || null,
          stopsAffectingScore: iso(stopsAffecting),
          dropsOffReport: iso(dropsOff),
          stillAffectsScore: stopsAffecting > now,
          monthsUntilScoreRelief: stopsAffecting > now
            ? Math.max(1, Math.round((stopsAffecting.getTime() - now.getTime()) / (30.44 * 24 * 3600 * 1000)))
            : 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.pulledDate.localeCompare(a.pulledDate));

    const active = inquiries.filter((i) => i.stillAffectsScore);
    const count12 = active.length;
    const nextRelief = active.length
      ? active.map((i) => i.stopsAffectingScore).sort()[0]
      : null;

    let windowAssessment: 'clean' | 'light' | 'heavy';
    let windowNote: string;
    if (count12 === 0) {
      windowAssessment = 'clean';
      windowNote = 'No hard inquiries currently affecting your scores — this is a clean window to apply if the rest of your file is ready.';
    } else if (count12 <= 2) {
      windowAssessment = 'light';
      windowNote = `${count12} inquir${count12 === 1 ? 'y is' : 'ies are'} still factored into your scores. One or two is normal — additional applications add cost but are not disqualifying on their own.`;
    } else {
      windowAssessment = 'heavy';
      windowNote = `${count12} inquiries are still affecting your scores — stacking more applications now is expensive. Every month you wait, the oldest ones stop counting.`;
    }

    return {
      inquiries,
      activeCount: count12,
      nextScoreRelief: nextRelief,
      windowAssessment,
      windowNote,
      rateShoppingNote:
        'Rate-shopping windows: under FICO scoring, multiple auto, mortgage, or student-loan inquiries inside a 14–45 day window (depending on scoring version) generally count as ONE inquiry. If you are shopping those products, batch the applications inside two weeks — spreading them out is what costs you.',
    };
  }

  /** Coverage stats for ops monitoring. */
  async coverage() {
    const [total, verified, lenders] = await Promise.all([
      this.obsRepo.count(),
      this.obsRepo.count({ where: { source: 'report_import' } }),
      this.obsRepo.query(`SELECT COUNT(DISTINCT creditor_key)::int AS n FROM lender_pull_observations`),
    ]);
    return { totalObservations: total, verifiedObservations: verified, distinctLenders: lenders[0]?.n || 0 };
  }
}
