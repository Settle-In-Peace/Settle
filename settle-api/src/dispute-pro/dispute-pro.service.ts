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
import { StripeService } from '../stripe/stripe.service';

export const DISPUTE_PRO_PRICE_MONTHLY = 19.99;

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
  ) {}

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
  async entitled(userId: string): Promise<boolean> {
    const [sub, enrollment] = await Promise.all([
      this.repo.findOne({ where: { userId } }),
      this.enrollmentsRepo.findOne({ where: { userId, status: 'active' as const } }),
    ]);
    return this.isEntitled(sub) || Boolean(enrollment);
  }

  async getStatus(userId: string) {
    const [subscription, enrollment] = await Promise.all([
      this.repo.findOne({ where: { userId } }),
      this.enrollmentsRepo.findOne({ where: { userId, status: 'active' as const } }),
    ]);
    return {
      entitled: this.isEntitled(subscription) || Boolean(enrollment),
      entitledViaMonitoring: !this.isEntitled(subscription) && Boolean(enrollment),
      monitoringEnrollmentActive: Boolean(enrollment),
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
