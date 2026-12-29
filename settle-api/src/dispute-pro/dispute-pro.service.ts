import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DisputeProSubscription } from './entities/dispute-pro-subscription.entity';
import { User } from '../entities/user.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { StripeService } from '../stripe/stripe.service';

export const DISPUTE_PRO_PRICE_MONTHLY = 19.99;
/** Post-founding-window standard rate (docs/CREDIT_TOOLS_GATE.md §1.4 —
 *  locked 2026-12-29). Founding subscribers never reprice: they're on the
 *  founding Stripe price object, not a coupon that can expire. The flip is
 *  an env change (STRIPE_PRICE_DISPUTE_PRO → the standard price id), never
 *  a code change. */
export const DISPUTE_PRO_STANDARD_PRICE_MONTHLY = 24.99;

/**
 * When a monitoring enrollment ends, Pro does not cliff off mid-dispute.
 * Members keep access for GRACE_DAYS after the enrollment leaves 'active'
 * (approximated by the enrollment row's last status update) with a visible
 * countdown — a conversion moment, not a punishment. Access to already-
 * generated letters and records is never revoked regardless.
 */
export const MONITORING_GRACE_DAYS = 14;

@Injectable()
export class DisputeProService {
  constructor(
    private readonly configService: ConfigService,
    private readonly stripeService: StripeService,
    @InjectRepository(DisputeProSubscription)
    private readonly repo: Repository<DisputeProSubscription>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(CreditMonitorEnrollment)
    private readonly enrollmentsRepo: Repository<CreditMonitorEnrollment>,
    @InjectRepository(ReportImport)
    private readonly reportImportsRepo: Repository<ReportImport>,
  ) {}

  /**
   * Three-bureau completeness (docs/CREDIT_TOOLS_GATE.md §1.6) — the honest
   * value requirement the owner locked: full analysis needs all three
   * bureaus because tradelines differ across them. A 'merged' tri-merge
   * upload counts as all three in one file. Bureaus older than 45 days
   * don't count toward completeness — stale data isn't analysis-ready.
   */
  async bureauCompleteness(userId: string): Promise<{
    bureaus: string[];
    complete: boolean;
    freshestReportAgeDays: number | null;
    stale: boolean;
  }> {
    const rows = await this.reportImportsRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    const now = Date.now();
    const WINDOW_MS = 45 * 24 * 3_600_000;
    const fresh = rows.filter((r) => now - new Date(r.createdAt).getTime() < WINDOW_MS);
    const set = new Set<string>();
    for (const r of fresh) {
      const b = (r.bureau || '').toLowerCase();
      if (b === 'merged') {
        set.add('equifax');
        set.add('experian');
        set.add('transunion');
      } else if (['equifax', 'experian', 'transunion'].includes(b)) {
        set.add(b);
      }
    }
    const freshest = rows[0] ? new Date(rows[0].createdAt).getTime() : null;
    const ageDays = freshest ? Math.floor((now - freshest) / (24 * 3_600_000)) : null;
    return {
      bureaus: [...set].sort(),
      complete: set.size >= 3,
      freshestReportAgeDays: ageDays,
      stale: ageDays != null && ageDays > 30,
    };
  }

  get configured() {
    return Boolean(this.configService.get<string>('STRIPE_PRICE_DISPUTE_PRO'));
  }

  isEntitled(subscription?: DisputeProSubscription | null): boolean {
    return Boolean(subscription && ['active', 'trialing'].includes(subscription.status));
  }

  /**
   * Pro entitlement has two honest paths: (a) a direct flat monthly software
   * subscription, or (b) an active credit-monitoring enrollment made through
   * our partner referral — Pro is included because the membership itself
   * (billed by the provider) powers the automated monthly report refreshes
   * the escalation campaign tracks results with. We earn a commission from
   * the provider on (b); consumers see that disclosure wherever it's offered.
   */
  /**
   * Most-recent enrollment of any status — the grace window keys off the
   * row's last update, which is when it left 'active' in practice.
   */
  private async latestEnrollment(userId: string): Promise<CreditMonitorEnrollment | null> {
    return this.enrollmentsRepo.findOne({ where: { userId }, order: { updatedAt: 'DESC' } });
  }

  /** ms timestamp grace expiry for a lapsed enrollment, or null if outside grace. */
  private graceUntil(enrollment?: CreditMonitorEnrollment | null): number | null {
    if (!enrollment || enrollment.status === 'active') return null;
    if (!['cancelled', 'unenrolled', 'paused'].includes(enrollment.status)) return null;
    const endedAt = enrollment.updatedAt ? new Date(enrollment.updatedAt).getTime() : 0;
    if (!endedAt) return null;
    const expiry = endedAt + MONITORING_GRACE_DAYS * 24 * 60 * 60 * 1000;
    return Date.now() < expiry ? expiry : null;
  }

  async entitled(userId: string): Promise<boolean> {
    const [sub, enrollment] = await Promise.all([
      this.repo.findOne({ where: { userId } }),
      this.latestEnrollment(userId),
    ]);
    return (
      this.isEntitled(sub) ||
      enrollment?.status === 'active' ||
      this.graceUntil(enrollment) !== null
    );
  }

  async getStatus(userId: string) {
    const [subscription, enrollment, completeness] = await Promise.all([
      this.repo.findOne({ where: { userId } }),
      this.latestEnrollment(userId),
      this.bureauCompleteness(userId),
    ]);
    const activeEnrollment = enrollment?.status === 'active' ? enrollment : null;
    const graceExpiry = this.graceUntil(enrollment);
    return {
      entitled:
        this.isEntitled(subscription) || Boolean(activeEnrollment) || graceExpiry !== null,
      entitledViaMonitoring: !this.isEntitled(subscription) && Boolean(activeEnrollment),
      monitoringEnrollmentActive: Boolean(activeEnrollment),
      /** Set when Pro continues only because the monitoring grace window is open. */
      graceEndsAt: graceExpiry ? new Date(graceExpiry).toISOString() : null,
      graceDays: MONITORING_GRACE_DAYS,
      bureauCompleteness: completeness,
      status: subscription?.status || null,
      canceledAt: subscription?.canceledAt || null,
      priceMonthly: DISPUTE_PRO_PRICE_MONTHLY,
      checkoutConfigured: this.configured,
      includes: [
        'Round 2+ escalation and method-of-verification letters',
        'Unlimited creditor/collector letter analysis',
        'Ongoing campaign tracking across rounds',
        'SI coach chat that knows your credit file, disputes, and deadlines',
        'Personalized lender matching from verified bureau-pull data',
        'SMS deadline reminders when bureau response windows close',
      ],
      disclosures: [
        'Flat monthly software subscription. No fee is contingent on bureau outcomes or deletions.',
        'Founding members lock $19.99/mo forever — the standard rate becomes $24.99/mo when the founding window closes.',
        'Round 1 self-print dispute letters remain free.',
        'Cancel anytime through the Stripe billing portal.',
      ],
    };
  }

  async createCheckout(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!this.configured) {
      throw new ServiceUnavailableException('Dispute Pro checkout is not configured yet.');
    }
    let subscription = await this.repo.findOne({ where: { userId } });
    if (this.isEntitled(subscription)) {
      throw new ConflictException('Dispute Pro is already active for this account.');
    }
    if (subscription?.stripeSubscriptionId && ['active', 'trialing', 'past_due'].includes(subscription.status)) {
      throw new ConflictException('A Stripe subscription already exists — manage billing instead of checking out again.');
    }
    subscription = subscription || this.repo.create({ userId });
    subscription.status = 'pending_checkout';
    subscription.canceledAt = undefined;
    await this.repo.save(subscription);

    const session = await this.stripeService.createDisputeProCheckoutSession(user);
    return { url: session.url, sessionId: session.id };
  }
}
