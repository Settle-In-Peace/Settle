import { Injectable, Logger, NotFoundException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReportImport, ReportImportStatus, ParsedTradeline } from './entities/report-import.entity';
import { Debt } from '../entities/debt.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { LlmClientService, LlmNotConfiguredError, LlmUpstreamError } from '../ai/llm-client.service';
import { ConfirmTradelineDto } from './dto/report-import.dto';
import { ReferralPartnersService } from '../referral-partners/referral-partners.service';
import { LenderPullsService } from '../lender-pulls/lender-pulls.service';
import { ReferralMilestoneType } from '../referral-partners/entities/referral-milestone.entity';
import { ConsumerReferralsService } from '../consumer-referrals/consumer-referrals.service';
import { Optional } from '@nestjs/common';

// Tri-merge reports with full creditor-contact directories flatten to
// 150-300k chars. Gemini flash-lite's context absorbs this easily; the
// extraction instructions already exclude those sections from OUTPUT.
const MAX_SOURCE_CHARS = 400_000;
// Credit-report extraction is a long-form JSON generation job. The shared
// si-gateway's free upstreams routinely exceed the generic 20s LLM timeout,
// so this workflow gets a longer explicit budget (same production setting
// used by sibling apps).
const PARSE_TIMEOUT_MS = 60_000;

const EXTRACTION_SYSTEM = `You are a credit-report tradeline extraction engine. You receive raw text extracted from a consumer credit report PDF (Equifax, Experian, TransUnion, or a merged tri-merge report) and return strict JSON only — no commentary, no markdown.

Output shape:
{
  "bureau": "equifax" | "experian" | "transunion" | "merged" | "unknown",
  "tradelines": [
    {
      "creditor": string,              // creditor/collector name, cleaned of noise
      "accountType": string,           // one of: "credit card", "personal loan", "auto loan", "student loan", "medical", "collection", "mortgage", "utility", "other"
      "balance": number | null,        // current amount owed in dollars
      "originalAmount": number | null, // original loan/credit amount or high credit
      "status": string | null,         // e.g. "open", "closed", "charge-off", "collection", "current", "delinquent"
      "paymentStatus": string | null,  // e.g. "current", "30 days late", "120 days late", "in collections"
      "accountNumberMasked": string | null,
      "dateOpened": string | null,     // ISO or as-printed
      "lastPaymentDate": string | null,
      "monthlyPayment": number | null
    }
  ]
}

Rules:
- Include ONLY actual credit accounts and collections — never inquiries, personal information, addresses, employers, or public records sections.
- Collection-agency entries count as tradelines (accountType "collection"); note the original creditor in the creditor field when printed as "ORIGINAL CREDITOR — COLLECTOR".
- Use null for any value not printed. Never invent numbers.
- DEROGATORY STATUS IS THE MOST IMPORTANT FIELD. Accounts shown as DEROG, "charge off", "in collections", "past due", or with any late-payment history MUST carry that in status or paymentStatus — never report them as "current". When the report groups accounts into positive/negative sections, use that grouping.
- Balances: every tradeline in a bureau report prints a balance or amount-owed figure. Work hard to associate the correct dollar figure with each account — a balance of 0 is only correct for accounts explicitly shown as paid/zero.
- Extract ALL tradelines in the document, however many there are — do not stop early, do not summarize, do not omit closed accounts.
- If the same account appears twice (duplicate reporting), include it once.
- Dollar amounts: strip $ and commas, return plain numbers.`;

/**
 * Pass-2 extraction — report-level bureau intelligence: scores, personal
 * information as-printed per bureau, inquiries, and per-bureau summaries.
 * Kept separate from tradeline extraction on purpose: the tradeline pass is
 * proven and output-heavy; this pass is small and independent, so a failure
 * here degrades the bureau-view UI without breaking imports. The per-bureau
 * comparison IS the dispute product — mismatched names, addresses and
 * account details across bureaus are factual-dispute ammunition.
 */
const BUREAU_EXTRACTION_SYSTEM = `You are a credit-report bureau-metadata extraction engine. You receive raw text from a consumer credit report PDF (often a tri-merge) and return strict JSON only — no commentary, no markdown.

Output shape:
{
  "scores": {
    "model": string | null,            // e.g. "VantageScore 3.0" or "FICO 8" as printed
    "asOf": string | null,             // report date as printed
    "equifax": number | null,
    "experian": number | null,
    "transunion": number | null
  },
  "personalInfo": {
    "names": [{ "value": string, "bureaus": string[] }],         // each distinct name variant AS PRINTED, bureaus reporting it
    "birthYear": [{ "value": string, "bureaus": string[] }],
    "addresses": [{ "value": string, "bureaus": string[], "current": boolean | null, "street": string | null, "unit": string | null, "city": string | null, "state": string | null, "zip": string | null }],
    "birthDates": [{ "value": string, "bureaus": string[] }],    // full date-of-birth variants AS PRINTED (e.g. "03/15/1975") — distinct from birthYear
    "employers": [{ "value": string, "bureaus": string[], "updated": string | null }],
    "ssnMasked": string | null           // masked form only, e.g. "xxxxx4585" — never digits beyond what is printed
  },
  "inquiries": [{ "creditor": string, "date": string | null, "bureau": string | null, "type": string | null }],
  "creditorContacts": [{ "name": string, "address": string | null, "phone": string | null }],   // the report's creditor/furnisher contact directory section
  "bureauSummaries": {
    "equifax":    { "totalAccounts": number|null, "openAccounts": number|null, "positiveAccounts": number|null, "negativeAccounts": number|null, "totalCreditLimit": number|null, "availableCredit": number|null, "utilizationPct": number|null, "inquiryCount": number|null, "publicRecords": number|null, "averageAgeYears": number|null },
    "experian":   { same shape },
    "transunion": { same shape }
  }
}

Rules:
- Only include sections actually present in the document; use null for anything not printed. Never invent values.
- Names/addresses/employers: capture EVERY distinct printed variant per bureau — differences between bureaus matter and must be preserved exactly as printed (spacing, abbreviations).
- Addresses: beyond the exact printed value, parse each address into components when discernible — street (house number + street name, no unit), unit (apartment/suite designator only, e.g. "APT H" → "H"), city, state (2-letter), zip (5 or 9 digit). Null when not discernible; never guess.
- Birth dates: many reports print a full date of birth in personal information — capture it exactly as printed in birthDates, separately from any standalone birth year.
- For single-bureau reports, fill only that bureau's keys; use null elsewhere.
- Inquiries: hard inquiries only, with the bureau each appears on.
- Creditor contacts: tri-merge and full reports usually print a directory of furnisher mailing addresses and phone numbers (sometimes titled "creditor contacts", "subscriber information", or similar). Capture EVERY entry with its exact printed name, full mailing address, and phone. These are consumer-critical — a missing entry is a data loss. If the report prints no such section, return an empty array.
- Numbers: strip $ and commas.`;

/**
 * Pass-3 extraction — per-account tri-bureau matrix. Tri-merge reports print
 * each tradeline once per bureau with DIFFERENT masks, spellings, conditions
 * and balances; those mismatches are factual-dispute ammunition, so they are
 * extracted as a compact per-bureau matrix rather than flattened away.
 * Compact keys keep 55+ accounts inside the output-token budget.
 */
const MATRIX_EXTRACTION_SYSTEM = `You are a credit-report tri-bureau comparison extraction engine. You receive raw text from a tri-merge credit report and return strict JSON only — no commentary.

Output shape:
{
  "accounts": [
    {
      "name": string,                 // canonical creditor name
      "eq": { "n": string|null, "m": string|null, "c": string|null, "p": string|null, "b": number|null } | null,
      "exp": { same shape } | null,
      "tu": { same shape } | null
    }
  ]
}

Key meanings per bureau object: n = creditor name AS PRINTED by that bureau, m = masked account number as printed, c = account CONDITION as printed (OPEN/CLOSED/DEROG etc), p = PAYMENT STATUS as printed (CURRENT, LATE 30/60/90 DAYS, OVER 120 DAYS PAST DUE, COLLECTION, CHARGE-OFF etc), b = balance in dollars or null. Bureau value is null when that bureau does not report the account.

CROSS-BUREAU PAYMENT-STATUS ACCURACY IS THE POINT OF THIS EXTRACTION. When one bureau prints CURRENT and another prints LATE or COLLECTION for the same account, both cannot be correct — capture each bureau's printed value faithfully and never average or merge them.

Rules:
- One row per unique account — match accounts across bureaus even when names/masks differ slightly (bureaus abbreviate differently); use the printed masks and dates to match.
- Never invent values; if a field is not printed use null.
- Extract ALL accounts however many there are — do not stop early.
- NEGATIVE ACCOUNTS ARE MANDATORY: any account where ANY bureau prints LATE, PAST DUE, COLLECTION, CHARGE-OFF, or DEROG must appear in the output no matter what — if length forces a choice, drop small positive revolving accounts instead. Missing a negative account is a critical failure.`;

/** Map credit-report account types onto the debts table's enum-ish types. */
function mapDebtType(accountType: string): string {
  const t = (accountType || '').toLowerCase();
  if (t.includes('credit card') || t.includes('collection') || t.includes('charge')) return 'credit_card';
  if (t.includes('personal loan')) return 'personal_loan';
  if (t.includes('student')) return 'student_loan';
  if (t.includes('medical')) return 'medical';
  return 'other';
}

@Injectable()
export class ReportImportService {
  private readonly logger = new Logger(ReportImportService.name);

  constructor(
    @InjectRepository(ReportImport)
    private readonly importsRepo: Repository<ReportImport>,
    @InjectRepository(Debt)
    private readonly debtsRepo: Repository<Debt>,
    @InjectRepository(CreditMonitorEnrollment)
    private readonly enrollmentsRepo: Repository<CreditMonitorEnrollment>,
    private readonly lenderPulls: LenderPullsService,
    private readonly llm: LlmClientService,
    @Optional() private readonly referralPartners?: ReferralPartnersService,
    @Optional() private readonly consumerReferrals?: ConsumerReferralsService,
  ) {}

  async parse(userId: string, text: string, bureauHint?: string) {
    // Normalize runs of spaces/tabs but KEEP newlines — bureau PDFs linearize
    // as column-ish rows and the line structure is what lets the extractor
    // associate balance/status fields with the correct account.
    const trimmed = (text || '')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (trimmed.length < 200) {
      throw new BadRequestException(
        'Not enough report text to parse — make sure the PDF is a credit report, not a scan/image.',
      );
    }
    const source = trimmed.slice(0, MAX_SOURCE_CHARS);

    let extracted: { bureau?: string; tradelines?: ParsedTradeline[] } | null;
    try {
      extracted = (await this.llm.chatJson<{ bureau?: string; tradelines?: ParsedTradeline[] }>(
        [
          { role: 'system', content: EXTRACTION_SYSTEM },
          {
            role: 'user',
            content: `Credit report text${bureauHint ? ` (user says bureau: ${bureauHint})` : ''}:\n\n${source}`,
          },
        ],
        {
          maxTokens: 16_000,
          temperature: 0,
          timeoutMs: PARSE_TIMEOUT_MS,
          userId,
          // Gemini's flash-lite free tier answers this extraction in seconds.
          // OpenRouter's free reasoning models often burn their budget before
          // emitting content, so prefer Gemini while retaining full failover.
          providerHint: 'gemini-free',
        },
      )) || {};
    } catch (err) {
      if (err instanceof LlmNotConfiguredError) throw err;
      this.logger.error(`report-import parse upstream error: ${err}`);
      if (err instanceof LlmUpstreamError) {
        throw new ServiceUnavailableException(
          'Report parsing is temporarily unavailable — please try again in a few minutes.',
        );
      }
      throw new BadRequestException(
        'Could not parse this report — try a different bureau file or enter debts manually.',
      );
    }

    const rawLines = (extracted.tradelines || []).filter(
      (t) => t && typeof t.creditor === 'string' && t.creditor.trim().length > 1,
    );
    // Tri-merge reports print the same account once per bureau section — the
    // extractor then emits it two or three times. Same creditor + same last-4
    // is the same account (two Capital One cards have different last-4s, so
    // legitimate duplicates survive); rows without a parseable last-4 are
    // never collapsed because there is no safe key.
    const seen = new Set<string>();
    const tradelines = rawLines.filter((t) => {
      const last4 = (t.accountNumberMasked || '').replace(/\D/g, '').slice(-4);
      if (!last4) return true;
      const key = `${t.creditor.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}|${last4}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (tradelines.length === 0) {
      throw new BadRequestException(
        'No credit accounts found in this file — check that you uploaded the full credit report.',
      );
    }

    const record = await this.importsRepo.save(
      this.importsRepo.create({
        userId,
        bureau: extracted.bureau || bureauHint || 'unknown',
        status: ReportImportStatus.PARSED,
        tradelines,
        sourceChars: source.length,
      }),
    );

    // Passes 2+3 (bureau metadata + account matrix) run in the background —
    // they enrich the report view but are irrelevant to the review screen the
    // user is waiting on. Awaiting them serially pushed total parse time past
    // the client's timeout window, so users saw abort errors on imports that
    // actually succeeded server-side (and re-imported in confusion).
    void this.runMetadataPasses(record.id, source, userId).catch((err) =>
      this.logger.warn(`background metadata passes failed for import ${record.id}: ${(err as Error).message}`),
    );

    return {
      id: record.id,
      bureau: record.bureau,
      tradelines: record.tradelines,
      truncated: trimmed.length > MAX_SOURCE_CHARS,
    };
  }
  /**
   * Background enrichment passes — bureau metadata (scores, personal info,
   * summaries) and the per-account tri-bureau matrix. Runs after the parse
   * response so users never wait on it; failures are recorded in _meta and
   * surfaced in the report UI as partial extraction.
   */
  private async runMetadataPasses(importId: string, source: string, userId: string) {
    const record = await this.importsRepo.findOne({ where: { id: importId } });
    if (!record) return;

    // Pass 2: bureau-level metadata (scores, personal info variants,
    // inquiries, per-bureau summaries). Best-effort — the tradelines are the
    // import; a metadata failure must never break it.
    const extractionMeta: Record<string, string> = {};
    try {
      const bureauData = await this.llm.chatJson<Record<string, unknown>>(
        [
          { role: 'system', content: BUREAU_EXTRACTION_SYSTEM },
          { role: 'user', content: `Credit report text:\n\n${source}` },
        ],
        // 16k, matching the other passes: the creditorContacts directory adds
        // ~100-150 tokens per furnisher on top of scores/personalInfo, and
        // truncation is catastrophic here — chatJson can't parse partial JSON,
        // so an 8k overflow would silently null the entire bureau-metadata pass.
        { maxTokens: 16_000, temperature: 0, timeoutMs: PARSE_TIMEOUT_MS, userId, providerHint: 'gemini-free' },
      );
      if (bureauData && Object.keys(bureauData).length) {
        // Fill derivable summary gaps the LLM commonly misses: utilization is
        // (limit - available) / limit when both figures printed.
        const sums = (bureauData as { bureauSummaries?: Record<string, { utilizationPct?: number | null; totalCreditLimit?: number | null; availableCredit?: number | null }> }).bureauSummaries;
        if (sums) {
          for (const sum of Object.values(sums)) {
            if (sum && sum.utilizationPct == null && sum.totalCreditLimit && sum.availableCredit != null && sum.totalCreditLimit > 0) {
              sum.utilizationPct = Math.round(((sum.totalCreditLimit - sum.availableCredit) / sum.totalCreditLimit) * 100);
            }
          }
        }
        record.bureauData = bureauData as never;
        // Bureau-pull flywheel: anonymized inquiry observations feed the
        // lender-pull dataset. Best-effort — never breaks the import.
        try {
          const counted = await this.lenderPulls.recordInquiriesFromImport(importId, bureauData);
          if (counted) extractionMeta.pullObservations = String(counted);
        } catch (pullErr) {
          this.logger.warn(`lender-pull observation hook failed (non-fatal): ${(pullErr as Error).message}`);
        }
        extractionMeta.pass2 = 'ok';
      } else {
        extractionMeta.pass2 = 'empty';
        this.logger.warn('bureau-metadata extraction returned empty (non-fatal)');
      }
    } catch (err) {
      extractionMeta.pass2 = `failed: ${(err as Error).message?.slice(0, 200)}`;
      this.logger.warn(`bureau-metadata extraction failed (non-fatal): ${(err as Error).message}`);
    }

    // Pass 3: per-account tri-bureau matrix. Independent best-effort pass —
    // heaviest output of the three, so isolated to fail alone.
    try {
      const matrix = await this.llm.chatJson<Record<string, unknown>>(
        [
          { role: 'system', content: MATRIX_EXTRACTION_SYSTEM },
          { role: 'user', content: `Credit report text:\n\n${source}` },
        ],
        { maxTokens: 16_000, temperature: 0, timeoutMs: PARSE_TIMEOUT_MS, userId, providerHint: 'gemini-free' },
      );
      if (matrix && Array.isArray((matrix as { accounts?: unknown[] }).accounts)) {
        record.bureauData = { ...(record.bureauData || {}), accountMatrix: matrix.accounts } as never;
        extractionMeta.pass3 = `ok:${(matrix as { accounts: unknown[] }).accounts.length}`;
      } else {
        extractionMeta.pass3 = 'empty';
        this.logger.warn('account-matrix extraction returned no accounts (non-fatal)');
      }
    } catch (err) {
      extractionMeta.pass3 = `failed: ${(err as Error).message?.slice(0, 200)}`;
      this.logger.warn(`account-matrix extraction failed (non-fatal): ${(err as Error).message}`);
    }
    record.bureauData = { ...(record.bureauData || {}), _meta: { ...extractionMeta, at: new Date().toISOString() } } as never;
    if (record.bureauData && Object.keys(record.bureauData).length) {
      // Partial-column update, never a full-entity save: this background pass
      // holds a snapshot loaded BEFORE the user confirms the import, so
      // save(record) here clobbers status/confirmedAt/confirmResult written
      // by confirm() in the meantime — silently breaking import status and
      // double-confirm idempotency (observed in prod 2026-12-17).
      await this.importsRepo.update({ id: importId }, { bureauData: record.bureauData });
    }
  }



  /**
   * Rescan-diff engine — compares the two most recent imports and reports
   * what changed. This is the retention core of the product: new collections
   * appearing (red), items deleted (green — the wins), balances and statuses
   * moving, and score deltas per bureau. Identity matching mirrors the
   * confirm dedupe: creditor + last-4, so same-name distinct accounts
   * don't collapse.
   */
  async getOne(userId: string, id: string) {
    const rec = await this.importsRepo.findOne({ where: { id, userId } });
    if (!rec) throw new BadRequestException('import not found');
    return rec;
  }

  async diffLatest(userId: string) {
    const imports = await this.importsRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 2,
    });
    const withLines = imports.filter((r) => (r.tradelines?.length ?? 0) > 0);
    if (withLines.length < 2) {
      return { available: false as const, reason: 'diff_needs_two_imports' };
    }
    const [latest, previous] = withLines;

    const key = (t: ParsedTradeline) => {
      const mask = (t.accountNumberMasked || '').replace(/\D/g, '').slice(-4);
      return `${(t.creditor || '').trim().toLowerCase()}|${mask}`;
    };
    const prevMap = new Map(previous.tradelines.map((t) => [key(t), t]));
    const nextMap = new Map(latest.tradelines.map((t) => [key(t), t]));

    const added: ParsedTradeline[] = [];
    const removed: ParsedTradeline[] = [];
    const changed: {
      creditor: string;
      accountNumberMasked: string | null;
      changes: { field: string; before: string | null; after: string | null }[];
    }[] = [];

    for (const [k, line] of nextMap) {
      if (!prevMap.has(k)) {
        added.push(line);
        continue;
      }
      const before = prevMap.get(k)!;
      const deltas: { field: string; before: string | null; after: string | null }[] = [];
      const cmp = (field: 'balance' | 'status' | 'paymentStatus' | 'monthlyPayment') => {
        const b = before[field];
        const a = line[field];
        if (String(b ?? '') !== String(a ?? '')) {
          deltas.push({ field, before: b == null ? null : String(b), after: a == null ? null : String(a) });
        }
      };
      cmp('balance');
      cmp('status');
      cmp('paymentStatus');
      cmp('monthlyPayment');
      if (deltas.length) {
        changed.push({ creditor: line.creditor, accountNumberMasked: line.accountNumberMasked, changes: deltas });
      }
    }
    for (const [k, line] of prevMap) {
      if (!nextMap.has(k)) removed.push(line);
    }

    // Score deltas per bureau when both imports carry pass-2 extraction.
    const scoreDelta: Record<string, { before: number; after: number; delta: number }> = {};
    const readScores = (rec: typeof latest) => (rec.bureauData as { scores?: Record<string, number | null> } | undefined)?.scores || {};
    const beforeScores = readScores(previous);
    const afterScores = readScores(latest);
    for (const bureau of ['equifax', 'experian', 'transunion']) {
      const b = beforeScores?.[bureau];
      const a = afterScores?.[bureau];
      if (typeof b === 'number' && typeof a === 'number') {
        scoreDelta[bureau] = { before: b, after: a, delta: a - b };
      }
    }

    return {
      available: true as const,
      previousImportAt: previous.createdAt,
      latestImportAt: latest.createdAt,
      added,
      removed,
      changed,
      scoreDelta,
    };
  }

  async list(userId: string) {
    return this.importsRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 20,
    });
  }

  async confirm(userId: string, importId: string, selected: ConfirmTradelineDto[]) {
    const record = await this.importsRepo.findOne({ where: { id: importId, userId } });
    if (!record) throw new NotFoundException('Import not found');

    // Idempotency: a confirm that already completed returns its original
    // result instead of creating a second copy of every debt (double-clicks
    // and retried requests were a confirmed source of duplicate rows).
    if (record.confirmedAt && record.confirmResult) {
      return { ...record.confirmResult, total: selected.length, idempotent: true };
    }

    const last4Of = (masked?: string | null): string =>
      (masked || '').replace(/\D/g, '').slice(-4);
    // Account identity = creditor + last-4. Creditor-only matching collapses
    // genuinely distinct accounts that share a furnisher name (two Capital One
    // cards, two Care Credit tradelines); the last-4 separates them. Rows
    // without a last-4 fall back to creditor+type+balance — still tighter than
    // name-alone, which was merging distinct accounts in both directions.
    // Creditor normalization strips everything but alphanumerics: bureau
    // parses vary in case/punctuation ("Jpmcb Card Services" vs "JPMCB CARD
    // SERVICES,") and punctuation-only differences must not defeat dedupe.
    const normCreditor = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const keyFor = (creditor: string, last4: string, type?: string | null, balance?: number | null): string => {
      const c = normCreditor(creditor);
      if (last4) return `${c}|${last4}`;
      return `${c}|${(type || '').toLowerCase().replace(/[^a-z0-9]/g, '')}|${Number(balance ?? 0).toFixed(2)}`;
    };

    const existing = await this.debtsRepo.find({ where: { userId } });
    const existingKeys = new Map(
      existing.map((d) => [keyFor(d.creditor, d.accountLast4 || '', d.type, d.balance), d]),
    );
    // Rows already absorbed by a fuzzy match this batch — an existing row may
    // upgrade or refresh at most once per confirm, so distinct same-creditor
    // accounts within one report can't collapse onto a single row.
    const fuzzyUsed = new Set<string>();
    const balanceEq = (a: unknown, b: unknown) => Number(a ?? 0).toFixed(2) === Number(b ?? 0).toFixed(2);
    // Fuzzy fallback for asymmetric parses: the same account imported once
    // with a masked account number and once without produces keys that never
    // intersect, which was the confirmed source of duplicate debt rows.
    // creditor+balance equality is required; distinct same-creditor accounts
    // at different balances never merge, and equal-balance collisions are
    // bounded by the one-upgrade-per-row batch guard.
    const fuzzyMatch = (t: { creditor: string; balance?: number | null }, last4: string): Debt | undefined => {
      const nc = normCreditor(t.creditor);
      return existing.find((d) => {
        if (fuzzyUsed.has(d.id)) return false;
        if (normCreditor(d.creditor) !== nc) return false;
        if (!balanceEq(d.balance, t.balance)) return false;
        if (last4) {
          // upgrade path: only rows still missing a last-4 (a row carrying a
          // DIFFERENT last-4 is a genuinely different account)
          return !d.accountLast4;
        }
        return true;
      });
    };

    let created = 0;
    const skipped: string[] = [];

    for (const t of selected) {
      const last4 = last4Of(t.accountNumberMasked);
      const key = keyFor(t.creditor, last4, t.accountType, t.balance);
      let prior = existingKeys.get(key);
      let upgraded = false;
      if (!prior) {
        prior = fuzzyMatch(t, last4);
        if (prior) {
          fuzzyUsed.add(prior.id);
          if (last4 && !prior.accountLast4) {
            prior.accountLast4 = last4;
            upgraded = true;
          }
        }
      }
      if (prior) {
        // Refresh balance on the existing record rather than duplicating the debt.
        const dirty = upgraded || (t.balance != null && Number(t.balance) !== Number(prior.balance));
        if (dirty) {
          if (t.balance != null) prior.balance = t.balance;
          await this.debtsRepo.save(prior);
        }
        // Re-key the row in the lookup when it gained a last-4 so later
        // tradelines in this batch hit the exact-key path.
        if (upgraded) {
          existingKeys.set(keyFor(prior.creditor, prior.accountLast4 || '', prior.type, prior.balance), prior);
        }
        skipped.push(t.creditor);
        continue;
      }
      const notesParts = [
        `Imported from ${record.bureau} credit report`,
        t.status ? `reported status: ${t.status}` : null,
        t.accountType ? `reported type: ${t.accountType}` : null,
        t.notes || null,
      ].filter(Boolean);
      const row = await this.debtsRepo.save(
        this.debtsRepo.create({
          userId,
          creditor: t.creditor.slice(0, 100),
          balance: t.balance ?? 0,
          originalBalance: t.originalAmount ?? undefined,
          type: mapDebtType(t.accountType),
          status: 'active',
          accountLast4: last4 || undefined,
          notes: notesParts.join('; '),
        }),
      );
      existingKeys.set(key, row);
      created += 1;
    }

    record.status = ReportImportStatus.CONFIRMED;
    record.confirmedAt = new Date();
    record.confirmResult = { created, skipped };
    await this.importsRepo.save(record);

    if (this.referralPartners) {
      void this.referralPartners.recordProgressEvent(userId, ReferralMilestoneType.REPORT_IMPORTED);
    }
    if (this.consumerReferrals) {
      void this.consumerReferrals.markActivated(userId);
    }

    // Hosted-enrollment activation: a confirmed report import is evidence the
    // member completed checkout and holds their report — the workspace is now
    // genuinely useful to them, so a pending hosted enrollment flips active.
    // (Direct vendor verification is impossible for IDIQ hosted memberships:
    // the member portal is bot-shielded; see .devin/AGENT_STATE.md 2026-12-12.)
    try {
      const enrollment = await this.enrollmentsRepo.findOne({
        where: { userId },
        order: { createdAt: 'DESC' },
      });
      if (
        enrollment &&
        ['idiq', 'mfsn'].includes(enrollment.provider) &&
        enrollment.status === 'pending' &&
        ['hosted-redirect', 'pending-verification'].includes(
          enrollment.enrollmentState?.step ?? '',
        )
      ) {
        enrollment.status = 'active';
        enrollment.enrollmentState = {
          ...(enrollment.enrollmentState ?? {}),
          step: 'completed',
          verifiedAt: new Date().toISOString(),
          verifyMethod: 'report-import',
          updatedAt: new Date().toISOString(),
        };
        await this.enrollmentsRepo.save(enrollment);
      }
    } catch (err) {
      // activation is best-effort — a failed flip must never break the import itself
      this.logger.warn(`enrollment activation hook failed: ${(err as Error).message}`);
    }

    return { created, skipped, total: selected.length };
  }
}
