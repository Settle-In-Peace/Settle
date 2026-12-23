import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DisputeItem, DisputeItemStatus, DisputeItemType } from '../disputes/entities/dispute-item.entity';
import { DisputeRound, DisputeRoundStatus } from '../disputes/entities/dispute-round.entity';
import { ReportImport, ReportImportStatus } from '../report-import/entities/report-import.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { CfpbService } from '../cfpb/cfpb.service';

export interface SiSuggestion {
  /** Stable key — clients can dismiss per-user without guessing. */
  id: string;
  priority: number;
  category: 'report' | 'dispute' | 'round' | 'collections' | 'monitoring' | 'evidence';
  title: string;
  body: string;
  actionLabel?: string;
  actionHref?: string;
  evidence?: string;
}

const DAY_MS = 86_400_000;

function daysSince(date?: Date | string | null): number | null {
  if (!date) return null;
  const t = new Date(date).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / DAY_MS);
}

/**
 * SI suggestions engine — deterministic rules over the user's dispute,
 * report, and enrollment state. Deliberately NOT LLM-generated: in the
 * credit domain every suggestion must be reproducible, honest, and free
 * of hallucinated legal claims. Copy is educational and consumer-directed —
 * it never promises outcomes and never instructs the user to dispute facts
 * they know are accurate.
 */
@Injectable()
export class SuggestionsService {
  private readonly logger = new Logger(SuggestionsService.name);

  constructor(
    @InjectRepository(DisputeItem)
    private readonly items: Repository<DisputeItem>,
    @InjectRepository(DisputeRound)
    private readonly rounds: Repository<DisputeRound>,
    @InjectRepository(ReportImport)
    private readonly imports: Repository<ReportImport>,
    @InjectRepository(CreditMonitorEnrollment)
    private readonly enrollments: Repository<CreditMonitorEnrollment>,
    private readonly cfpb: CfpbService,
  ) {}

  async forUser(userId: string): Promise<{ suggestions: SiSuggestion[]; generatedAt: string }> {
    const [items, rounds, imports, enrollment] = await Promise.all([
      this.items.find({ where: { userId } }),
      this.rounds.find({ where: { userId }, order: { createdAt: 'DESC' } }),
      this.imports.find({ where: { userId }, order: { createdAt: 'DESC' } }),
      this.enrollments.findOne({ where: { userId }, order: { createdAt: 'DESC' } }).catch(() => null),
    ]);

    const out: SiSuggestion[] = [];
    const confirmedImport = imports.find(
      (i) => i.status === ReportImportStatus.CONFIRMED || Boolean(i.confirmedAt),
    );
    const unresolved = items.filter(
      (i) => !['resolved_deleted', 'resolved_verified', 'resolved_updated'].includes(i.status),
    );
    const identified = items.filter((i) => i.status === DisputeItemStatus.IDENTIFIED);
    const collections = items.filter((i) => i.itemType === DisputeItemType.COLLECTION);
    const verified = items.filter((i) => i.status === DisputeItemStatus.RESOLVED_VERIFIED);
    const latestRound = rounds[0];

    // 1. No usable report — everything starts here.
    if (!confirmedImport) {
      out.push({
        id: 'import-report',
        priority: 95,
        category: 'report',
        title: 'Start by importing your credit report',
        body: 'Everything in this workspace runs off your actual tradelines. Import any bureau PDF — the file is read in your browser and never uploaded.',
        actionLabel: 'Import report',
        actionHref: '/report-import',
      });
    }

    // 2. Report imported but nothing analyzed yet.
    if (confirmedImport && items.length === 0) {
      out.push({
        id: 'analyze-import',
        priority: 92,
        category: 'report',
        title: 'Run the analysis on your imported report',
        body: 'Your report is saved but the negative-item inventory hasn\'t been built. One click analyzes every tradeline and drafts recommendations.',
        actionLabel: 'Analyze report items',
        actionHref: '/dashboard/disputes#analyze',
        evidence: `${confirmedImport.tradelines?.length ?? 0} tradelines imported ${daysSince(confirmedImport.createdAt) ?? 0}d ago`,
      });
    }

    // 3. Items analyzed but sitting unmailed — letters go stale fast.
    if (identified.length > 0 && !latestRound) {
      out.push({
        id: 'generate-first-packet',
        priority: 90,
        category: 'round',
        title: `Generate your round-1 packet — ${identified.length} item${identified.length === 1 ? '' : 's'} ready`,
        body: 'Analysis is done but no letters exist yet. Bureau disputes are time-sensitive in practice: the longer accurate-but-negative items sit unchallenged, the longer they report. Fill in the identity block and generate the packet, then review every letter before mailing.',
        actionLabel: 'Go to packet generator',
        actionHref: '/dashboard/disputes#round-packet',
        evidence: `${identified.length} items in identified status`,
      });
    }

    // 4. Draft round never sent — the single most common stall point.
    if (latestRound && latestRound.status === DisputeRoundStatus.DRAFT) {
      const age = daysSince(latestRound.createdAt);
      out.push({
        id: 'mail-draft-round',
        priority: age != null && age > 5 ? 93 : 85,
        category: 'round',
        title: `Round ${latestRound.roundNumber} letters are still unsent`,
        body: `Letters do nothing inside your account — bureaus only act on what arrives in the mail. Print, sign, and send by certified mail (free self-mail or Sprint Mail fulfillment). Mark the round sent so the response clock starts tracking.${age != null && age > 5 ? ` These letters were drafted ${age} days ago — verify balances are still accurate before mailing.` : ''}`,
        actionLabel: 'Open round packet',
        actionHref: '/dashboard/disputes#timeline',
        evidence: age != null ? `drafted ${age}d ago` : undefined,
      });
    }

    // 5. Response deadline approaching or passed.
    if (latestRound?.responseDeadline) {
      const deadline = new Date(latestRound.responseDeadline).getTime();
      const daysLeft = Math.ceil((deadline - Date.now()) / DAY_MS);
      if (daysLeft > 0 && daysLeft <= 5) {
        out.push({
          id: 'deadline-approaching',
          priority: 80,
          category: 'round',
          title: `Bureau response window closes in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`,
          body: 'Check your mail and online bureau portals for responses. If the deadline passes with no response, you may choose to escalate — the no-response itself becomes part of your paper trail.',
          actionLabel: 'Open timeline',
          actionHref: '/dashboard/disputes#timeline',
        });
      } else if (daysLeft <= 0) {
        const overdue = Math.abs(daysLeft);
        out.push({
          id: 'deadline-passed',
          priority: 88,
          category: 'round',
          title: `Response deadline passed ${overdue} day${overdue === 1 ? '' : 's'} ago`,
          body: 'If you received nothing, that non-response is itself significant: record outcomes for each item, and you may consider a method-of-verification round or filing a complaint at consumerfinance.gov/complaint — the CFPB asks the company to respond, typically within 15 days.',
          actionLabel: 'Record outcomes',
          actionHref: '/dashboard/disputes#timeline',
        });
      }
    }

    // 6. Verified items — round 2 with method-of-verification pressure.
    if (verified.length > 0) {
      out.push({
        id: 'mov-round',
        priority: 75,
        category: 'round',
        title: `${verified.length} verified item${verified.length === 1 ? '' : 's'} — consider the method-of-verification round`,
        body: 'A "verified" response isn\'t the end. You may ask the bureau exactly HOW it verified — the method-of-verification request is your right under FCRA §611(a)(7), and weak verification is a common failure point. Review your facts first: only escalate items you genuinely believe are inaccurate.',
        actionLabel: 'Review items',
        actionHref: '/dashboard/disputes#timeline',
        evidence: verified.map((v) => v.furnisherName).slice(0, 3).join(', '),
      });
    }

    // 7. Collections-specific guidance — pay-for-delete is a distinct path.
    if (collections.length > 0) {
      out.push({
        id: 'collections-strategy',
        priority: 70,
        category: 'collections',
        title: `${collections.length} collection${collections.length === 1 ? '' : 's'} in inventory — know your two tracks`,
        body: 'Collections give you two independent options you can run in parallel: dispute factual inaccuracies with the bureaus, AND/OR negotiate directly with the collector. If you ever negotiate payment, get any deletion agreement in writing before paying — a verbal promise is unenforceable, and payment alone does not remove accurate reporting.',
        evidence: collections.map((c) => c.furnisherName).slice(0, 3).join(', '),
      });
    }

    // 8. CFPB pattern evidence — live complaint data per furnisher.
    const evidenceTargets = unresolved
      .filter((i) => [DisputeItemType.COLLECTION, DisputeItemType.CHARGEOFF].includes(i.itemType))
      .slice(0, 2);
    for (const item of evidenceTargets) {
      try {
        const stats = await this.cfpb.companyStats(item.furnisherName);
        if (stats.matchedName && stats.totalComplaints > 100) {
          out.push({
            id: `cfpb-evidence-${item.id}`,
            priority: 60,
            category: 'evidence',
            title: `CFPB pattern evidence exists for ${item.furnisherName}`,
            body: `The CFPB public database shows ${stats.totalComplaints.toLocaleString()} complaints against ${stats.matchedName}${stats.topIssues.length ? ` — top issue: "${stats.topIssues[0]}"` : ''}. If you escalate to a CFPB complaint or method-of-verification round, referencing documented complaint patterns is legitimate factual context.`,
            evidence: `${stats.timelyResponsePct ?? '?'}% timely response rate · source: consumerfinance.gov public database`,
          });
        }
      } catch (err) {
        this.logger.debug(`cfpb evidence probe failed for ${item.furnisherName}: ${(err as Error).message}`);
      }
    }

    // 9. Monitoring gap — disputes end, reports don't.
    if (!enrollment || enrollment.status !== 'active') {
      out.push({
        id: 'monitoring-gap',
        priority: 40,
        category: 'monitoring',
        title: 'Keep watch after the dispute rounds end',
        body: 'Items can reappear or new ones can surface months later. Monitoring through our bureau partner is a paid membership billed by them — optional, and separate from the free dispute tools here.',
        actionLabel: 'Review monitoring',
        actionHref: '/dashboard/credit',
      });
    }

    out.sort((a, b) => b.priority - a.priority);
    return { suggestions: out.slice(0, 5), generatedAt: new Date().toISOString() };
  }
}
