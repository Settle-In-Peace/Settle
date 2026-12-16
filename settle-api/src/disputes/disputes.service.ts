import { BadRequestException, ForbiddenException, Injectable, HttpException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DisputeItem,
  DisputeItemStatus,
  DisputeItemType,
  DisputeStrategy,
} from './entities/dispute-item.entity';
import { DisputeRound, DisputeRoundStatus } from './entities/dispute-round.entity';
import { DisputeProService } from '../dispute-pro/dispute-pro.service';
import { DisputeLetter, DisputeLetterType } from './entities/dispute-letter.entity';
import { ReportImport, ParsedTradeline } from '../report-import/entities/report-import.entity';
import { ConsumerIdentity, DisputeLettersService } from './dispute-letters.service';
import { ReferralPartnersService } from '../referral-partners/referral-partners.service';
import { ReferralMilestoneType } from '../referral-partners/entities/referral-milestone.entity';
import { AcknowledgmentsService } from '../acknowledgments/acknowledgments.service';

const BUREAUS = ['equifax', 'experian', 'transunion'];
const TERMINAL_STATUSES = [
  DisputeItemStatus.RESOLVED_DELETED,
  DisputeItemStatus.RESOLVED_VERIFIED,
  DisputeItemStatus.RESOLVED_UPDATED,
  DisputeItemStatus.NO_RESPONSE,
];

/** Items eligible for a new packet. Verified/updated/no-response outcomes feed the next round; mailed and investigating items are intentionally excluded so users do not send overlapping bureau rounds. */
const PACKET_ELIGIBLE_STATUSES = [
  DisputeItemStatus.IDENTIFIED,
  DisputeItemStatus.LETTER_READY,
  DisputeItemStatus.RESOLVED_VERIFIED,
  DisputeItemStatus.RESOLVED_UPDATED,
  DisputeItemStatus.NO_RESPONSE,
];

export interface ManualDisputeInput {
  furnisherName: string;
  accountLast4?: string;
  itemType?: DisputeItemType;
  bureaus?: string[];
  balance?: number | null;
  dateReported?: string;
  dateOpened?: string;
  lastPaymentDate?: string;
  notes?: string;
  statusText?: string;
  paymentStatus?: string;
  intentToPay?: boolean;
  userAssertion?: 'never_mine' | 'not_authorized' | 'incorrect_balance' | 'incorrect_dates' | 'not_late';
}

export interface AnalyzeDisputesBody {
  /** Analyze tradelines already saved by report-import. */
  importId?: string;
  /** Or analyze a parsed report payload directly using the report-import tradeline shape. */
  tradelines?: ParsedTradeline[];
  bureau?: string;
  /** Manual entries can be combined with either imported-data mode. */
  items?: ManualDisputeInput[];
}

interface Recommendation {
  itemType: DisputeItemType;
  strategy: DisputeStrategy;
  reasonCodes: string[];
  explanation: string;
}

function normalizeBureau(value?: string | null): string[] {
  const bureau = (value || '').toLowerCase();
  if (BUREAUS.includes(bureau)) return [bureau];
  if (bureau === 'merged' || bureau === 'unknown' || !bureau) return [...BUREAUS];
  return [...BUREAUS];
}

function normalizeBureaus(values?: string[]): string[] {
  const clean = (values || []).map((v) => v.toLowerCase()).filter((v) => BUREAUS.includes(v));
  return clean.length ? [...new Set(clean)] : [...BUREAUS];
}

function parseDate(value?: string | null): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString().slice(0, 10);
}

function yearsOld(value?: string): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 7);
  return date < cutoff;
}

function inferType(input: {
  itemType?: DisputeItemType;
  accountType?: string | null;
  status?: string | null;
  paymentStatus?: string | null;
}): DisputeItemType {
  if (input.itemType && Object.values(DisputeItemType).includes(input.itemType)) return input.itemType;
  const text = `${input.accountType || ''} ${input.status || ''} ${input.paymentStatus || ''}`.toLowerCase();
  if (text.includes('medical')) return DisputeItemType.MEDICAL;
  if (text.includes('inquiry')) return DisputeItemType.INQUIRY;
  if (text.includes('public record') || text.includes('bankrupt') || text.includes('judgment') || text.includes('lien')) return DisputeItemType.PUBLIC_RECORD;
  if (text.includes('collection')) return DisputeItemType.COLLECTION;
  if (text.includes('charge') || text.includes('charged off') || text.includes('charge-off')) return DisputeItemType.CHARGEOFF;
  if (text.includes('late') || text.includes('delinquent') || text.includes('30 days') || text.includes('60 days') || text.includes('90 days')) return DisputeItemType.LATE_PAYMENT;
  // DEROG is the bureaus' canonical negative-condition flag (tri-merge
  // reports print it as the account CONDITION, not in the type or payment
  // status). Without this, derog-coded accounts that aren't explicitly
  // labeled collection/charge-off/late — e.g. a factoring-company entry
  // like Midland reporting as type OTHER — fall through and vanish from
  // the negative inventory entirely.
  if (text.includes('derog') || text.includes('unpaid')) return DisputeItemType.CHARGEOFF;
  return DisputeItemType.OTHER;
}

function recommend(input: {
  itemType: DisputeItemType;
  balance?: number | null;
  dateReported?: string;
  dateOpened?: string;
  lastPaymentDate?: string;
  paymentStatus?: string | null;
  statusText?: string | null;
  intentToPay?: boolean;
  userAssertion?: ManualDisputeInput['userAssertion'];
}): Recommendation {
  const reasons = new Set<string>();
  const type = input.itemType;
  const oldDate = input.lastPaymentDate || input.dateReported || input.dateOpened;
  const isOld = yearsOld(oldDate);
  const payment = (input.paymentStatus || '').toLowerCase();
  const status = (input.statusText || '').toLowerCase();

  if (input.userAssertion === 'never_mine') reasons.add('never_mine');
  if (input.userAssertion === 'not_authorized') reasons.add('unauthorized');
  if (input.userAssertion === 'incorrect_balance') reasons.add('inaccurate_balance');
  if (input.userAssertion === 'incorrect_dates') reasons.add('inaccurate_dates');
  if (input.userAssertion === 'not_late') reasons.add('inaccurate_payment_history');

  if (isOld && [DisputeItemType.COLLECTION, DisputeItemType.CHARGEOFF, DisputeItemType.LATE_PAYMENT, DisputeItemType.MEDICAL].includes(type)) {
    reasons.add('outdated');
    return {
      itemType: type,
      strategy: DisputeStrategy.FACTUAL_DISPUTE,
      reasonCodes: [...reasons],
      explanation: 'This item appears to be near or beyond the seven-year reporting window that applies to many adverse credit-report items. The recommended first step is a factual dispute asking the bureau to verify the dates and delete any information that is obsolete or cannot be verified.',
    };
  }

  if (type === DisputeItemType.LATE_PAYMENT) {
    if (input.userAssertion === 'not_late') {
      return {
        itemType: type,
        strategy: DisputeStrategy.FACTUAL_DISPUTE,
        reasonCodes: [...reasons],
        explanation: 'You indicated that the payment was not late. Do not use a goodwill request for a fact you dispute; the recommended first step is a factual accuracy dispute asking the bureau and furnisher to verify the payment history with account-level records.',
      };
    }
    reasons.add('isolated_late_payment');
    return {
      itemType: type,
      strategy: DisputeStrategy.GOODWILL,
      reasonCodes: [...reasons],
      explanation: 'This appears to be a late payment rather than a collection or charge-off. When the rest of the account history is otherwise positive, a goodwill request is often the cleanest first step because it asks the furnisher for a manual adjustment without disputing facts you know are accurate. Use this only if the late-payment notation is accurate or you are asking for leniency.',
    };
  }

  if (type === DisputeItemType.COLLECTION) {
    if ((input.balance ?? 0) > 0 && input.intentToPay && input.userAssertion !== 'never_mine' && input.userAssertion !== 'incorrect_balance' && input.userAssertion !== 'incorrect_dates') {
      reasons.add('collection_balance_open');
      reasons.add('settlement_intent');
      return {
        itemType: type,
        strategy: DisputeStrategy.PAY_FOR_DELETE,
        reasonCodes: [...reasons],
        explanation: 'This is an open collection with a balance, and you indicated that you may be willing to resolve it. A written settlement-and-deletion proposal lets you ask for complete written terms before paying. Do not rely on a verbal promise, and do not use this approach if the account is not yours or the balance is wrong.',
      };
    }
    reasons.add('unverifiable_or_incomplete');
    return {
      itemType: type,
      strategy: DisputeStrategy.FACTUAL_DISPUTE,
      reasonCodes: [...reasons],
      explanation: 'Collections commonly involve transferred account data, changing balances, missing original-creditor detail, or mismatched dates. The recommended first step is a factual bureau dispute requiring verification of the specific balance, dates, status, and completeness of the tradeline.',
    };
  }

  if (type === DisputeItemType.MEDICAL) {
    reasons.add('medical_billing_complexity');
    reasons.add('incomplete_or_unverifiable');
    return {
      itemType: type,
      strategy: DisputeStrategy.FACTUAL_DISPUTE,
      reasonCodes: [...reasons],
      explanation: 'Medical collections can involve insurance adjustments, patient-responsibility changes, and provider-to-collector handoffs. A factual dispute should make the bureau verify the balance, dates, furnisher, and account status instead of assuming the transferred data is complete.',
    };
  }

  if (type === DisputeItemType.INQUIRY) {
    reasons.add(input.userAssertion === 'not_authorized' ? 'unauthorized' : 'possibly_unauthorized');
    return {
      itemType: type,
      strategy: DisputeStrategy.FACTUAL_DISPUTE,
      reasonCodes: [...reasons],
      explanation: 'Credit inquiries should only be disputed when you did not authorize them or cannot connect them to an application you made. If you do not recognize this inquiry, a factual dispute can ask the bureau to verify permissible purpose and authorization.',
    };
  }

  if (type === DisputeItemType.CHARGEOFF) {
    reasons.add('inaccurate_or_incomplete');
    return {
      itemType: type,
      strategy: DisputeStrategy.FACTUAL_DISPUTE,
      reasonCodes: [...reasons],
      explanation: 'Charge-offs often turn on exact dates, balances, payment history, and account-status coding. A factual dispute is recommended because small date or balance errors can affect how long and how accurately the item reports.',
    };
  }

  if (type === DisputeItemType.PUBLIC_RECORD) {
    reasons.add('inaccurate_or_incomplete');
    return {
      itemType: type,
      strategy: DisputeStrategy.FACTUAL_DISPUTE,
      reasonCodes: [...reasons],
      explanation: 'Public-record items should match the underlying court or filing record exactly. A factual dispute asks the bureau to verify the source, dates, amounts, and identifying information before continuing to report it.',
    };
  }

  if (payment.includes('late') && !status.includes('collection') && !status.includes('charge')) {
    reasons.add('isolated_late_payment');
    return {
      itemType: type,
      strategy: DisputeStrategy.GOODWILL,
      reasonCodes: [...reasons],
      explanation: 'The account appears otherwise active or closed without collection language, while the payment history shows a late notation. Goodwill is the recommended first step when the notation is accurate but isolated.',
    };
  }

  if (type === DisputeItemType.PERSONAL_INFO) {
    reasons.add('identity_data_mismatch');
    return {
      itemType: type,
      strategy: DisputeStrategy.FACTUAL_DISPUTE,
      reasonCodes: [...reasons],
      explanation: 'Wrong or outdated personal information is independently disputable under FCRA §611 — and mismatched names, addresses, or birth data are how accounts from other people end up merged into a file. The recommended step is a factual correction request: the bureau must verify the identifying information it reports and correct or delete what it cannot verify.',
    };
  }

  reasons.add('inaccurate_or_incomplete');
  return {
    itemType: type,
    strategy: DisputeStrategy.FACTUAL_DISPUTE,
    reasonCodes: [...reasons],
    explanation: 'This item contains negative or potentially incomplete reporting details. The conservative first step is a factual dispute asking the bureau to verify the exact fields being reported rather than making claims the records do not support.',
  };
}

/**
 * SI priority ranking — rule-based, explainable, no outcome promises.
 * Two inputs: how much damage the item class does (severity) and how strong
 * the consumer's factual position is (grounds). Goodwill is capped low
 * because it is a favor request on facts the user accepts as accurate —
 * the weakest lever, however negative the item. The point of the ranking is
 * to focus early rounds on the strongest items instead of shotgun-disputing
 * everything at once, which bureaus can dismiss as frivolous.
 */
interface Priority {
  score: number;
  tier: 'high' | 'medium' | 'low';
  rationale: string;
}

function scorePriority(input: {
  itemType: DisputeItemType;
  strategy: DisputeStrategy;
  reasonCodes: string[];
  balance?: number | null;
}): Priority {
  const severity: Record<DisputeItemType, number> = {
    [DisputeItemType.COLLECTION]: 58,
    [DisputeItemType.CHARGEOFF]: 54,
    [DisputeItemType.PUBLIC_RECORD]: 54,
    [DisputeItemType.MEDICAL]: 48,
    [DisputeItemType.LATE_PAYMENT]: 34,
    [DisputeItemType.INQUIRY]: 18,
    [DisputeItemType.PERSONAL_INFO]: 42,
    [DisputeItemType.OTHER]: 28,
  };
  let score = severity[input.itemType] ?? 28;
  const factors: string[] = [];
  const codes = input.reasonCodes || [];

  if (codes.includes('outdated')) {
    score += 20;
    factors.push('near or past the seven-year reporting window');
  }
  if (codes.includes('never_mine') || codes.includes('unauthorized')) {
    score += 18;
    factors.push('you say it may not be yours');
  }
  if (codes.includes('inaccurate_balance') || codes.includes('inaccurate_dates') || codes.includes('inaccurate_payment_history')) {
    score += 10;
    factors.push('you dispute the reported facts');
  }
  const balance = input.balance ?? 0;
  if (balance >= 10000) {
    score += 10;
    factors.push('large reported balance');
  } else if (balance >= 1000) {
    score += 5;
  }

  if (input.strategy === DisputeStrategy.GOODWILL) {
    // A goodwill request concedes the facts are accurate — it is a favor,
    // not a dispute right, so it can never outrank factual grounds.
    score = Math.min(score, 45);
    if (!factors.length) factors.push('goodwill is a request for leniency, not a dispute right');
  }

  score = Math.max(5, Math.min(99, score));
  const tier: Priority['tier'] = score >= 65 ? 'high' : score >= 40 ? 'medium' : 'low';
  const typeLabel = input.itemType.replace(/_/g, ' ');
  const rationale = factors.length
    ? `${typeLabel[0].toUpperCase()}${typeLabel.slice(1)} — ${factors.slice(0, 2).join('; ')}.`
    : `${typeLabel[0].toUpperCase()}${typeLabel.slice(1)} — standard verification grounds.`;
  return { score, tier, rationale };
}

@Injectable()
export class DisputesService {
  constructor(
    private readonly disputePro: DisputeProService,
    @InjectRepository(DisputeItem) private readonly itemsRepo: Repository<DisputeItem>,
    @InjectRepository(DisputeRound) private readonly roundsRepo: Repository<DisputeRound>,
    @InjectRepository(DisputeLetter) private readonly lettersRepo: Repository<DisputeLetter>,
    @InjectRepository(ReportImport) private readonly importsRepo: Repository<ReportImport>,
    private readonly letters: DisputeLettersService,
    private readonly referralPartners: ReferralPartnersService,
    private readonly acknowledgments: AcknowledgmentsService,
  ) {}

  listItems(userId: string) {
    // Priority-ranked: strongest dispute candidates surface first. NULLS LAST
    // keeps unscored legacy rows below scored ones rather than floating on top.
    return this.itemsRepo
      .createQueryBuilder('item')
      .where('item.user_id = :userId', { userId })
      .orderBy('item.priority_score', 'DESC', 'NULLS LAST')
      .addOrderBy('item.updated_at', 'DESC')
      .getMany();
  }

  async createItem(userId: string, input: ManualDisputeInput) {
    if (!input?.furnisherName?.trim()) throw new BadRequestException('furnisherName is required');
    const analysis = this.analyzeManual(input);
    const entity = this.itemsRepo.create({
      userId,
      furnisherName: input.furnisherName.trim(),
      accountLast4: input.accountLast4?.replace(/\D/g, '').slice(-4) || undefined,
      itemType: analysis.itemType,
      bureaus: normalizeBureaus(input.bureaus),
      balance: input.balance ?? undefined,
      dateReported: parseDate(input.dateReported),
      dateOpened: parseDate(input.dateOpened),
      lastPaymentDate: parseDate(input.lastPaymentDate),
      strategy: analysis.strategy,
      reasonCodes: analysis.reasonCodes,
      siExplanation: analysis.explanation,
      notes: input.notes,
    });
    const priority = scorePriority({
      itemType: entity.itemType,
      strategy: entity.strategy,
      reasonCodes: entity.reasonCodes,
      balance: entity.balance,
    });
    entity.priorityScore = priority.score;
    entity.priorityTier = priority.tier;
    entity.priorityRationale = priority.rationale;
    return this.itemsRepo.save(entity);
  }

  async updateItem(userId: string, id: string, input: Partial<ManualDisputeInput> & { strategy?: DisputeStrategy; status?: DisputeItemStatus }) {
    const item = await this.getItem(userId, id);
    if (input.furnisherName !== undefined) item.furnisherName = input.furnisherName.trim();
    if (input.accountLast4 !== undefined) item.accountLast4 = input.accountLast4?.replace(/\D/g, '').slice(-4) || undefined;
    if (input.itemType !== undefined) {
      if (!Object.values(DisputeItemType).includes(input.itemType)) throw new BadRequestException('invalid itemType');
      item.itemType = input.itemType;
    }
    if (input.bureaus !== undefined) item.bureaus = normalizeBureaus(input.bureaus);
    if (input.balance !== undefined) item.balance = input.balance ?? undefined;
    if (input.dateReported !== undefined) item.dateReported = parseDate(input.dateReported);
    if (input.dateOpened !== undefined) item.dateOpened = parseDate(input.dateOpened);
    if (input.lastPaymentDate !== undefined) item.lastPaymentDate = parseDate(input.lastPaymentDate);
    if (input.notes !== undefined) item.notes = input.notes;
    if (input.strategy !== undefined) {
      if (!Object.values(DisputeStrategy).includes(input.strategy)) throw new BadRequestException('invalid strategy');
      item.strategy = input.strategy;
    }
    if (input.status !== undefined) {
      if (!Object.values(DisputeItemStatus).includes(input.status)) throw new BadRequestException('invalid status');
      item.status = input.status;
    }
    const refreshed = recommend({
      itemType: item.itemType,
      balance: item.balance,
      dateReported: item.dateReported,
      dateOpened: item.dateOpened,
      lastPaymentDate: item.lastPaymentDate,
      paymentStatus: input.paymentStatus,
      statusText: input.statusText,
      intentToPay: input.intentToPay,
      userAssertion: input.userAssertion,
    });
    item.reasonCodes = input.userAssertion || input.paymentStatus || input.statusText ? refreshed.reasonCodes : item.reasonCodes;
    if (!input.strategy) item.strategy = refreshed.strategy;
    item.siExplanation = refreshed.explanation;
    const priority = scorePriority({
      itemType: item.itemType,
      strategy: item.strategy,
      reasonCodes: item.reasonCodes,
      balance: item.balance,
    });
    item.priorityScore = priority.score;
    item.priorityTier = priority.tier;
    item.priorityRationale = priority.rationale;
    return this.itemsRepo.save(item);
  }

  async deleteItem(userId: string, id: string) {
    const item = await this.getItem(userId, id);
    await this.lettersRepo.delete({ itemId: item.id, userId });
    await this.itemsRepo.remove(item);
    return { deleted: true };
  }

  async getItem(userId: string, id: string) {
    const item = await this.itemsRepo.findOne({ where: { id, userId } });
    if (!item) throw new NotFoundException('dispute item not found');
    return item;
  }

  private analyzeManual(input: ManualDisputeInput): Recommendation {
    const itemType = inferType({
      itemType: input.itemType,
      status: input.statusText,
      paymentStatus: input.paymentStatus,
    });
    return recommend({
      itemType,
      balance: input.balance,
      dateReported: parseDate(input.dateReported),
      dateOpened: parseDate(input.dateOpened),
      lastPaymentDate: parseDate(input.lastPaymentDate),
      paymentStatus: input.paymentStatus,
      statusText: input.statusText,
      intentToPay: input.intentToPay,
      userAssertion: input.userAssertion,
    });
  }

  async analyze(userId: string, body: AnalyzeDisputesBody) {
    const analyzed: DisputeItem[] = [];

    if (body.importId) {
      const report = await this.importsRepo.findOne({ where: { id: body.importId, userId } });
      if (!report) throw new NotFoundException('report import not found');
      const matrix = (report.bureauData as { accountMatrix?: unknown[] } | undefined)?.accountMatrix;
      analyzed.push(...await this.analyzeTradelines(userId, report.tradelines || [], report.bureau, report.id, matrix));
    }

    if (Array.isArray(body.tradelines) && body.tradelines.length) {
      analyzed.push(...await this.analyzeTradelines(userId, body.tradelines, body.bureau));
    }

    for (const input of body.items || []) {
      if (!input?.furnisherName?.trim()) continue;
      const rec = this.analyzeManual(input);
      analyzed.push(await this.upsertAnalyzedItem(userId, {
        furnisherName: input.furnisherName.trim(),
        accountLast4: input.accountLast4?.replace(/\D/g, '').slice(-4) || undefined,
        itemType: rec.itemType,
        bureaus: normalizeBureaus(input.bureaus),
        balance: input.balance ?? undefined,
        dateReported: parseDate(input.dateReported),
        dateOpened: parseDate(input.dateOpened),
        lastPaymentDate: parseDate(input.lastPaymentDate),
        notes: input.notes,
      }, rec));
    }

    return {
      count: analyzed.length,
      items: analyzed,
      disclaimer: 'Software-generated analysis for your review. It does not predict outcomes, and you decide whether each letter is accurate before sending it.',
    };
  }

  /**
   * Cross-bureau mismatch detection — the strongest factual-dispute signal a
   * tri-merge report contains. When one bureau prints CURRENT and another
   * prints LATE/COLLECTION for the same account, both cannot be accurate:
   * the item upgrades from goodwill (a favor) to a factual dispute (a right),
   * and the letter quotes the mismatch verbatim.
   */
  private findMatrixRow(matrix: unknown[], creditor: string, last4?: string): Record<string, { n?: string; m?: string; c?: string; p?: string; b?: number } | null> | null {
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
    const target = norm(creditor);
    for (const row of matrix as Record<string, unknown>[]) {
      const name = norm(String(row?.name || ''));
      if (!name) continue;
      const nameHit = name.includes(target) || target.includes(name) || name === target;
      if (!nameHit) {
        // bureau-printed names often abbreviate — check those too
        const perBureau = ['eq', 'exp', 'tu'].map((k) => norm(String((row?.[k] as { n?: string } | null)?.n || '')));
        if (!perBureau.some((bn) => bn && (bn.includes(target) || target.includes(bn)))) continue;
      }
      if (last4) {
        const masks = ['eq', 'exp', 'tu'].map((k) => String((row?.[k] as { m?: string } | null)?.m || '').replace(/\D/g, '').slice(-4));
        // a mask mismatch does not rule out the row — bureaus print different
        // masks for the same account — but a matching mask confirms identity
        if (!masks.includes(last4) && !nameHit) continue;
      }
      return row as Record<string, { n?: string; m?: string; c?: string; p?: string; b?: number } | null>;
    }
    return null;
  }

  private mismatchEscalation(row: Record<string, { c?: string; p?: string } | null>): { detail: string } | null {
    const labels: Record<string, string> = { eq: 'Equifax', exp: 'Experian', tu: 'TransUnion' };
    const statuses: { bureau: string; value: string }[] = [];
    const conditions: { bureau: string; value: string }[] = [];
    for (const key of ['eq', 'exp', 'tu']) {
      const cell = row[key];
      if (!cell) continue;
      if (cell.p) statuses.push({ bureau: labels[key], value: cell.p });
      if (cell.c) conditions.push({ bureau: labels[key], value: cell.c });
    }
    const negative = (v: string) => /late|past due|collection|charge|derog/i.test(v);
    const current = (v: string) => /^current/i.test(v.trim());
    // payment-status contradiction: at least one bureau says current while
    // another reports late/collection — both cannot be accurate.
    if (statuses.length >= 2 && statuses.some((x) => current(x.value)) && statuses.some((x) => negative(x.value))) {
      return { detail: 'payment status mismatch: ' + statuses.map((x) => `${x.bureau} reports "${x.value}"`).join('; ') };
    }
    // otherwise, any disagreement between bureaus on payment status or
    // condition is still a factual-verification lever, though weaker.
    const uniq = (arr: { value: string }[]) => new Set(arr.map((x) => x.value.trim().toUpperCase())).size;
    if (statuses.length >= 2 && uniq(statuses) > 1) {
      return { detail: 'payment status mismatch: ' + statuses.map((x) => `${x.bureau} reports "${x.value}"`).join('; ') };
    }
    if (conditions.length >= 2 && uniq(conditions) > 1 && conditions.some((x) => negative(x.value))) {
      return { detail: 'account condition mismatch: ' + conditions.map((x) => `${x.bureau} reports "${x.value}"`).join('; ') };
    }
    return null;
  }

  private async analyzeTradelines(userId: string, tradelines: ParsedTradeline[], bureau?: string, sourceImportId?: string, accountMatrix?: unknown[]): Promise<DisputeItem[]> {
    const analyzed: DisputeItem[] = [];
    const bureaus = normalizeBureau(bureau);
    // Imports parsed before dedupe-at-import (and tri-merge PDFs that print
    // the same account per bureau section) carry duplicate tradelines. Same
    // creditor + same last-4 is one account — analyzing it twice produces
    // duplicate letters in a single packet, which no bureau should ever see.
    const seen = new Set<string>();
    for (const tradeline of tradelines || []) {
      if (!tradeline?.creditor?.trim()) continue;
      const dedupe4 = (tradeline.accountNumberMasked || '').replace(/\D/g, '').slice(-4);
      if (dedupe4) {
        const key = `${tradeline.creditor.trim().toLowerCase()}|${dedupe4}`;
        if (seen.has(key)) continue;
        seen.add(key);
      }
      const itemType = inferType({
        accountType: tradeline.accountType,
        status: tradeline.status,
        paymentStatus: tradeline.paymentStatus,
      });
      if (!this.isNegativeCandidate(itemType, tradeline)) continue;
      let rec = recommend({
        itemType,
        balance: tradeline.balance,
        dateOpened: parseDate(tradeline.dateOpened),
        lastPaymentDate: parseDate(tradeline.lastPaymentDate),
        paymentStatus: tradeline.paymentStatus,
        statusText: tradeline.status,
      });
      const last4 = tradeline.accountNumberMasked?.replace(/\D/g, '').slice(-4) || undefined;
      const matrixRow = accountMatrix?.length ? this.findMatrixRow(accountMatrix, tradeline.creditor, last4) : null;
      const mismatch = matrixRow ? this.mismatchEscalation(matrixRow) : null;
      if (mismatch) {
        const upgraded = rec.strategy !== DisputeStrategy.FACTUAL_DISPUTE;
        rec = {
          ...rec,
          strategy: DisputeStrategy.FACTUAL_DISPUTE,
          reasonCodes: [...new Set([...rec.reasonCodes, 'cross_bureau_mismatch'])],
          explanation: `The bureaus disagree with each other on this account — ${mismatch.detail}. Both cannot be accurate, which makes this a factual dispute under FCRA §611 regardless of what you remember: the letter quotes the contradiction and requires the bureau to verify which reporting is correct. ${upgraded ? 'This overrides the goodwill approach — never ask for a favor when the reporting itself is contradictory.' : ''}`.trim(),
        };
      }
      analyzed.push(await this.upsertAnalyzedItem(userId, {
        furnisherName: tradeline.creditor.trim(),
        accountLast4: tradeline.accountNumberMasked?.replace(/\D/g, '').slice(-4) || undefined,
        itemType,
        bureaus,
        balance: tradeline.balance ?? undefined,
        dateOpened: parseDate(tradeline.dateOpened),
        lastPaymentDate: parseDate(tradeline.lastPaymentDate),
        notes: `Imported status: ${tradeline.status || 'not printed'}; payment status: ${tradeline.paymentStatus || 'not printed'}${mismatch ? ` — cross-bureau ${mismatch.detail}` : ''}`,
        sourceImportId,
      }, rec));
    }
    return analyzed;
  }

  private isNegativeCandidate(type: DisputeItemType, tradeline: ParsedTradeline): boolean {
    if (type !== DisputeItemType.OTHER) return true;
    const text = `${tradeline.status || ''} ${tradeline.paymentStatus || ''}`.toLowerCase();
    return /late|delinquent|collection|charge|derog|unpaid/.test(text);
  }

  private async upsertAnalyzedItem(userId: string, values: Partial<DisputeItem>, rec: Recommendation): Promise<DisputeItem> {
    // Extraction variance across imports truncates or re-cases furnisher names
    // ("Midland Credit Manag" vs "Midland Credit Management") — an exact-lower
    // match would duplicate the item on every re-import. Normalize: strip
    // non-alphanumerics, then treat exact-match OR one-being-a-prefix-of-the-
    // other (truncation) as the same furnisher. Truncation tolerance is only
    // applied alongside the same last-4 + item type, so cross-furnisher false
    // merges are vanishingly unlikely.
    const norm = (v?: string) => (v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const target = norm(values.furnisherName);
    const candidates = await this.itemsRepo
      .createQueryBuilder('item')
      .where('item.user_id = :userId', { userId })
      .andWhere('item.item_type = :type', { type: rec.itemType })
      .andWhere('coalesce(item.account_last4, :blank) = coalesce(:last4, :blank)', {
        last4: values.accountLast4 || null,
        blank: '',
      })
      .getMany();
    const existing = candidates.find((item) => {
      const cand = norm(item.furnisherName);
      if (!cand || !target) return false;
      if (cand === target) return true;
      // prefix tolerance only for meaningful names — a two-letter stub must
      // never merge distinct furnishers
      if (cand.length < 4 || target.length < 4) return false;
      return cand.startsWith(target) || target.startsWith(cand);
    });

    if (existing) {
      existing.bureaus = [...new Set([...(existing.bureaus || []), ...(values.bureaus || [])])];
      existing.balance = values.balance ?? existing.balance;
      existing.dateOpened = values.dateOpened ?? existing.dateOpened;
      existing.lastPaymentDate = values.lastPaymentDate ?? existing.lastPaymentDate;
      if (!TERMINAL_STATUSES.includes(existing.status)) {
        // Escalation is sticky: an item upgraded to factual_dispute on
        // cross-bureau contradiction evidence must never silently downgrade
        // back to goodwill when a later import's matrix extraction is partial
        // or missing — absence of evidence is not evidence of accuracy, and
        // asking for a favor after citing a contradiction burns the consumer's
        // credibility with the furnisher.
        const downgrade =
          existing.strategy === DisputeStrategy.FACTUAL_DISPUTE &&
          (existing.reasonCodes || []).includes('cross_bureau_mismatch') &&
          rec.strategy !== DisputeStrategy.FACTUAL_DISPUTE;
        if (!downgrade) {
          existing.strategy = rec.strategy;
          existing.reasonCodes = rec.reasonCodes;
          existing.siExplanation = rec.explanation;
        }
      }
      // Notes carry the cross-bureau contradiction verbatim — the §611 letter
      // builds its centerpiece paragraph from them — so they must refresh on
      // re-analysis, not just at creation. Tradeline-sourced notes are
      // system-generated; user-entered context on manual items never passes
      // through this path.
      if (values.notes && values.notes !== existing.notes) {
        existing.notes = values.notes;
      }
      const priority = scorePriority({
        itemType: existing.itemType,
        strategy: existing.strategy,
        reasonCodes: existing.reasonCodes,
        balance: existing.balance,
      });
      existing.priorityScore = priority.score;
      existing.priorityTier = priority.tier;
      existing.priorityRationale = priority.rationale;
      return this.itemsRepo.save(existing);
    }

    const priority = scorePriority({
      itemType: rec.itemType,
      strategy: rec.strategy,
      reasonCodes: rec.reasonCodes,
      balance: values.balance,
    });
    return this.itemsRepo.save(this.itemsRepo.create({
      ...values,
      userId,
      strategy: rec.strategy,
      reasonCodes: rec.reasonCodes,
      siExplanation: rec.explanation,
      priorityScore: priority.score,
      priorityTier: priority.tier,
      priorityRationale: priority.rationale,
      status: DisputeItemStatus.IDENTIFIED,
    }));
  }

  async createRound(userId: string) {
    const latest = await this.roundsRepo.findOne({ where: { userId }, order: { roundNumber: 'DESC' } });
    const nextRoundNumber = (latest?.roundNumber || 0) + 1;
    // Round 1 is free forever — the core consumer-directed dispute flow.
    // Round 2+ escalation campaigns are the Dispute Pro software subscription.
    if (nextRoundNumber >= 2 && !(await this.disputePro.entitled(userId))) {
      throw new HttpException(
        {
          message:
            'Round 2 escalation letters are part of Dispute Pro — a flat monthly software subscription. Round 1 stays free.',
          upgradeRequired: true,
        },
        402,
      );
    }
    const round = this.roundsRepo.create({
      userId,
      roundNumber: nextRoundNumber,
      status: DisputeRoundStatus.DRAFT,
    });
    return this.roundsRepo.save(round);
  }

  listRounds(userId: string) {
    return this.roundsRepo.find({ where: { userId }, order: { roundNumber: 'DESC' } });
  }

  async getRound(userId: string, id: string) {
    const round = await this.roundsRepo.findOne({ where: { id, userId } });
    if (!round) throw new NotFoundException('dispute round not found');
    return round;
  }

  async generateRoundLetters(userId: string, roundId: string, consumer: ConsumerIdentity, itemIds?: string[]) {
    // No-lawsuit gate: letter generation is the one place the platform can
    // be mistaken for doing the work FOR the user, so the signed consumer
    // acknowledgment (self-service, no promised outcome, user reviews and
    // decides) is a hard precondition. Browsing, manual entry, and free
    // tools stay ungated. The error code is machine-readable so the web
    // client can open the acknowledgment screen instead of a dead error.
    const acknowledged = await this.acknowledgments.hasCurrentAcknowledgment(userId);
    if (!acknowledged) {
      throw new ForbiddenException('acknowledgment_required');
    }
    const round = await this.getRound(userId, roundId);
    const whereItems = await this.itemsRepo.find({ where: { userId } });
    const eligible = whereItems.filter((item) => {
      if (itemIds?.length && !itemIds.includes(item.id)) return false;
      return PACKET_ELIGIBLE_STATUSES.includes(item.status);
    });
    if (!eligible.length) throw new BadRequestException('no dispute items are ready for a new packet — wait for active investigations or record their outcomes first');

    // Furnisher contact directory from the consumer's latest credit report —
    // goodwill and settlement letters mail to the furnisher, not the bureau,
    // and a verified directory address beats the "verify before mailing"
    // placeholder that forces the consumer to hunt it down themselves.
    let creditorContacts: { name: string; address?: string | null; phone?: string | null }[] = [];
    try {
      const latestImport = await this.importsRepo.findOne({
        where: { userId },
        order: { createdAt: 'DESC' },
      });
      const contacts = (latestImport?.bureauData as { creditorContacts?: { name: string; address?: string | null; phone?: string | null }[] } | undefined)?.creditorContacts;
      if (Array.isArray(contacts)) creditorContacts = contacts.filter((c) => c?.name);
    } catch { /* enrichment is best-effort — letters still generate with the placeholder */ }

    await this.lettersRepo.delete({ roundId: round.id, userId });
    const saved: DisputeLetter[] = [];
    for (const item of eligible) {
      const type = this.letterTypeFor(item, round.roundNumber);
      if (type === DisputeLetterType.FCRA611 || type === DisputeLetterType.MOV || type === DisputeLetterType.ESCALATION) {
        for (const bureau of item.bureaus?.length ? item.bureaus : BUREAUS) {
          const body = this.letters.generate(type, item, consumer, bureau, round.roundNumber, creditorContacts);
          saved.push(await this.lettersRepo.save(this.lettersRepo.create({
            userId,
            itemId: item.id,
            roundId: round.id,
            bureau,
            letterType: type,
            body,
          })));
        }
      } else {
        const body = this.letters.generate(type, item, consumer, undefined, round.roundNumber, creditorContacts);
        saved.push(await this.lettersRepo.save(this.lettersRepo.create({
          userId,
          itemId: item.id,
          roundId: round.id,
          bureau: null,
          letterType: type,
          body,
        })));
      }
      item.status = DisputeItemStatus.LETTER_READY;
      await this.itemsRepo.save(item);
    }
    return { round, letters: saved };
  }

  private letterTypeFor(item: DisputeItem, roundNumber: number): DisputeLetterType {
    if (item.strategy === DisputeStrategy.GOODWILL) return DisputeLetterType.GOODWILL;
    if (item.strategy === DisputeStrategy.PAY_FOR_DELETE) return DisputeLetterType.PAY_FOR_DELETE;
    if (roundNumber <= 1) return DisputeLetterType.FCRA611;
    if (roundNumber === 2) return DisputeLetterType.MOV;
    return DisputeLetterType.ESCALATION;
  }

  async getRoundPacket(userId: string, roundId: string) {
    const round = await this.getRound(userId, roundId);
    const letters = await this.lettersRepo.find({ where: { userId, roundId }, order: { createdAt: 'ASC' } });
    const items = await this.itemsRepo.find({ where: { userId } });
    return {
      round,
      letters: letters.map((letter) => ({ ...letter, item: items.find((item) => item.id === letter.itemId) || null })),
    };
  }

  /** Consumer edits to a drafted letter. The review-every-letter promise is
   *  only real if inaccuracies can actually be corrected before printing —
   *  telling consumers to "edit" without an editor was a compliance-shaped
   *  hole. Editing is free-form by design: the consumer owns the letter. */
  async updateLetterBody(userId: string, letterId: string, body: string) {
    const letter = await this.lettersRepo.findOne({ where: { id: letterId, userId } });
    if (!letter) throw new NotFoundException('letter not found');
    const trimmed = (body || '').trim();
    if (trimmed.length < 40) throw new BadRequestException('letter body is too short to be a letter');
    if (trimmed.length > 20_000) throw new BadRequestException('letter body is too long');
    letter.body = trimmed;
    letter.userEdited = true;
    letter.editedAt = new Date();
    return this.lettersRepo.save(letter);
  }

  /**
   * Delete a draft round and its letters. Only drafts are removable — once a
   * round is marked mailed it becomes part of the consumer's dispute records,
   * which are never deleted (they are the user's own paper trail). Items left
   * in letter_ready with no letters remaining in any other round revert to
   * identified so they can be re-selected cleanly.
   */
  async deleteRound(userId: string, roundId: string) {
    const round = await this.getRound(userId, roundId);
    if (round.status !== DisputeRoundStatus.DRAFT) {
      throw new BadRequestException(
        'Only draft rounds can be removed. Rounds already marked mailed are part of your dispute records and stay on the timeline.',
      );
    }
    const letters = await this.lettersRepo.find({ where: { userId, roundId } });
    const itemIds = [...new Set(letters.map((l) => l.itemId).filter(Boolean))];
    await this.lettersRepo.delete({ userId, roundId });
    await this.roundsRepo.delete({ id: roundId, userId });
    for (const itemId of itemIds) {
      const item = await this.itemsRepo.findOne({ where: { id: itemId, userId } });
      if (!item || item.status !== DisputeItemStatus.LETTER_READY) continue;
      const remaining = await this.lettersRepo.count({ where: { userId, itemId } });
      if (remaining === 0) {
        item.status = DisputeItemStatus.IDENTIFIED;
        await this.itemsRepo.save(item);
      }
    }
    return { deleted: true };
  }

  async markRoundSent(userId: string, roundId: string, sentAt?: string) {
    const round = await this.getRound(userId, roundId);
    const sent = sentAt ? new Date(sentAt) : new Date();
    if (Number.isNaN(sent.getTime())) throw new BadRequestException('invalid sentAt date');
    round.sentAt = sent;
    round.status = DisputeRoundStatus.SENT;
    round.responseDeadline = new Date(sent.getTime() + 35 * 24 * 60 * 60 * 1000);
    await this.roundsRepo.save(round);
    void this.referralPartners.recordProgressEvent(
      userId,
      ReferralMilestoneType.DISPUTE_ROUND_SENT,
      { roundNumber: round.roundNumber },
    );

    const letters = await this.lettersRepo.find({ where: { userId, roundId } });
    for (const letter of letters) {
      const item = await this.itemsRepo.findOne({ where: { id: letter.itemId, userId } });
      if (item && !TERMINAL_STATUSES.includes(item.status)) {
        item.status = DisputeItemStatus.INVESTIGATING;
        await this.itemsRepo.save(item);
      }
    }
    return round;
  }

  async recordOutcome(userId: string, itemId: string, outcome: DisputeItemStatus, notes?: string) {
    if (!TERMINAL_STATUSES.includes(outcome) && outcome !== DisputeItemStatus.INVESTIGATING && outcome !== DisputeItemStatus.MAILED) {
      throw new BadRequestException('outcome must be investigating, mailed, resolved_deleted, resolved_verified, resolved_updated, or no_response');
    }
    const item = await this.getItem(userId, itemId);
    item.status = outcome;
    if (notes !== undefined) {
      item.notes = [item.notes, notes].filter(Boolean).join('\n\nOutcome note: ');
    }
    const saved = await this.itemsRepo.save(item);
    if (outcome === DisputeItemStatus.RESOLVED_DELETED) {
      const totalDeleted = await this.itemsRepo.count({
        where: { userId, status: DisputeItemStatus.RESOLVED_DELETED },
      });
      void this.referralPartners.recordProgressEvent(
        userId,
        ReferralMilestoneType.ITEMS_DELETED,
        { totalDeleted },
      );
    }
    if (TERMINAL_STATUSES.includes(outcome)) await this.maybeCompleteRounds(userId, itemId);
    return saved;
  }

  private async maybeCompleteRounds(userId: string, itemId: string) {
    const itemLetters = await this.lettersRepo.find({ where: { userId, itemId } });
    const roundIds = [...new Set(itemLetters.map((letter) => letter.roundId))];
    for (const roundId of roundIds) {
      const round = await this.roundsRepo.findOne({ where: { id: roundId, userId } });
      if (!round || round.status !== DisputeRoundStatus.SENT) continue;
      const roundLetters = await this.lettersRepo.find({ where: { userId, roundId } });
      const roundItemIds = [...new Set(roundLetters.map((letter) => letter.itemId))];
      let open = false;
      for (const roundItemId of roundItemIds) {
        const roundItem = await this.itemsRepo.findOne({ where: { id: roundItemId, userId } });
        if (roundItem && [DisputeItemStatus.MAILED, DisputeItemStatus.INVESTIGATING].includes(roundItem.status)) {
          open = true;
          break;
        }
      }
      if (!open) {
        round.status = DisputeRoundStatus.COMPLETED;
        await this.roundsRepo.save(round);
        void this.referralPartners.recordProgressEvent(
          userId,
          ReferralMilestoneType.DISPUTE_ROUND_COMPLETED,
          { roundNumber: round.roundNumber },
        );
      }
    }
  }

  async summary(userId: string) {
    const items = await this.itemsRepo.find({ where: { userId } });
    const rounds = await this.roundsRepo.find({ where: { userId }, order: { responseDeadline: 'ASC' } });
    const counts: Record<string, number> = {};
    for (const status of Object.values(DisputeItemStatus)) counts[status] = 0;
    for (const item of items) counts[item.status] = (counts[item.status] || 0) + 1;
    const aggregateDeletedItems = await this.itemsRepo.count({
      where: { status: DisputeItemStatus.RESOLVED_DELETED },
    });
    return {
      totalItems: items.length,
      counts,
      itemsDeleted: counts[DisputeItemStatus.RESOLVED_DELETED] || 0,
      aggregateDeletedItems,
      activeRounds: rounds.filter((round) => round.status !== DisputeRoundStatus.COMPLETED),
      upcomingDeadlines: rounds
        .filter((round) => round.responseDeadline && round.status === DisputeRoundStatus.SENT)
        .map((round) => ({ id: round.id, roundNumber: round.roundNumber, responseDeadline: round.responseDeadline })),
    };
  }
}
