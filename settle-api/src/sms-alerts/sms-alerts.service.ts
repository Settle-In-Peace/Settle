import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { TelnyxService } from '../auth/telnyx.service';
import { User } from '../entities/user.entity';
import { StripeService } from '../stripe/stripe.service';
import { DisputeProService } from '../dispute-pro/dispute-pro.service';
import { DisputeItem, DisputeItemStatus } from '../disputes/entities/dispute-item.entity';
import { DisputeLetter } from '../disputes/entities/dispute-letter.entity';
import { DisputeRound, DisputeRoundStatus } from '../disputes/entities/dispute-round.entity';
import { SmsAlertLog } from './entities/sms-alert-log.entity';
import { SmsAlertSubscription } from './entities/sms-alert-subscription.entity';

export const SMS_ALERTS_PRICE_MONTHLY = 3.99;
export const SMS_ALERTS_CONSENT_TEXT =
  'I expressly consent to receive transactional SMS deadline and status alerts from Settle In Peace at the phone number provided. Message frequency varies with dispute activity. Message and data rates may apply. I can reply STOP anytime. Alerts are reminders only and do not promise any bureau outcome.';

const TERMINAL_ITEM_STATUSES = [
  DisputeItemStatus.RESOLVED_DELETED,
  DisputeItemStatus.RESOLVED_VERIFIED,
  DisputeItemStatus.RESOLVED_UPDATED,
  DisputeItemStatus.NO_RESPONSE,
];
const STOP_KEYWORDS = new Set(['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit']);
const DAY_MS = 24 * 60 * 60 * 1000;

function normalizePhoneNumber(phone?: string | null): string | null {
  if (!phone || typeof phone !== 'string') return null;
  const trimmed = phone.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  if (trimmed.startsWith('+')) {
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  if (/^1\d{10}$/.test(digits)) return `+${digits}`;
  if (/^\d{10}$/.test(digits)) return `+1${digits}`;
  return null;
}

function lastTenDigits(phone?: string | null): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
}

@Injectable()
export class SmsAlertsService {
  private readonly logger = new Logger(SmsAlertsService.name);
  private sweepRunning = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly stripeService: StripeService,
    private readonly disputeProService: DisputeProService,
    private readonly telnyx: TelnyxService,
    @InjectRepository(SmsAlertSubscription)
    private readonly subscriptionsRepo: Repository<SmsAlertSubscription>,
    @InjectRepository(SmsAlertLog)
    private readonly logsRepo: Repository<SmsAlertLog>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(DisputeRound)
    private readonly roundsRepo: Repository<DisputeRound>,
    @InjectRepository(DisputeLetter)
    private readonly lettersRepo: Repository<DisputeLetter>,
    @InjectRepository(DisputeItem)
    private readonly itemsRepo: Repository<DisputeItem>,
  ) {}

  get configured() {
    return {
      stripePriceConfigured: Boolean(this.configService.get<string>('STRIPE_PRICE_SMS_ALERTS')),
      telnyxConfigured: Boolean(
        this.configService.get<string>('TELNYX_API_KEY') &&
          this.configService.get<string>('TELNYX_FROM_NUMBER'),
      ),
    };
  }

  isEntitled(subscription?: SmsAlertSubscription | null): boolean {
    return Boolean(
      subscription?.alertsEnabled &&
        !subscription.optedOutAt &&
        ['active', 'trialing'].includes(subscription.status),
    );
  }

  async getStatus(userId: string) {
    const [subscription, user] = await Promise.all([
      this.subscriptionsRepo.findOne({ where: { userId } }),
      this.usersRepo.findOne({ where: { id: userId } }),
    ]);
    return {
      // Standalone SMS pricing is retired — alerts are included with Settle Pro.
      includedWithPro: true,
      priceMonthly: 0,
      ...this.configured,
      entitled: this.isEntitled(subscription),
      phoneVerified: Boolean(user?.phoneVerified),
      accountPhone: user?.phone || null,
      consentText: SMS_ALERTS_CONSENT_TEXT,
      subscription: subscription
        ? {
            status: subscription.status,
            phone: subscription.phone,
            alertsEnabled: subscription.alertsEnabled,
            consentAt: subscription.consentAt,
            optedOutAt: subscription.optedOutAt,
            startedAt: subscription.startedAt,
            canceledAt: subscription.canceledAt,
            billingReviewNeeded: subscription.billingReviewNeeded,
          }
        : null,
    };
  }

  /**
   * The paid add-on signup is the express written consent record. Consent is
   * captured before Stripe checkout and stores the exact copy, timestamp, and IP.
   */
  async createCheckout(
    userId: string,
    input: { phone?: string; consent?: boolean },
    ipAddress?: string,
  ) {
    if (!input?.consent) {
      throw new BadRequestException('Express consent is required before SMS alerts can be enabled.');
    }
    const phone = normalizePhoneNumber(input.phone);
    if (!phone) {
      throw new BadRequestException('Enter a valid mobile phone number with country code.');
    }
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.phoneVerified || user.phone !== phone) {
      throw new BadRequestException('Verify this phone number before subscribing to SMS alerts.');
    }
    if (!this.configured.telnyxConfigured) {
      throw new ServiceUnavailableException(
        'SMS alerts are not available yet because SMS delivery is not configured.',
      );
    }

    // SMS deadline reminders are included with Settle Pro — there is no
    // standalone SMS subscription anymore. Pro members activate directly
    // here (consent + verified phone still required — TCPA is independent
    // of payment); everyone else is directed to Pro.
    const proEntitled = await this.disputeProService.entitled(userId);
    if (!proEntitled) {
      throw new ServiceUnavailableException(
        'SMS deadline reminders are included with Settle Pro. Subscribe to Pro to enable them.',
      );
    }

    let subscription = await this.subscriptionsRepo.findOne({ where: { userId } });
    if (this.isEntitled(subscription)) {
      throw new ConflictException('SMS alerts are already active for this account.');
    }
    // STOP currently leaves billing cleanup to the lead. Do not create a
    // second paid Stripe subscription while that prior subscription still
    // needs manual review; after cancellation webhooks mark it canceled, a
    // fresh affirmative consent + checkout is allowed.
    if (
      subscription?.billingReviewNeeded &&
      subscription.stripeSubscriptionId &&
      subscription.status !== 'canceled'
    ) {
      throw new ConflictException(
        'A prior STOP request is still undergoing billing review. Please contact support before resubscribing.',
      );
    }
    // Never create a second recurring Stripe subscription for a user who only
    // disabled delivery. They can re-consent and resume the existing paid sub.
    if (
      subscription?.stripeSubscriptionId &&
      ['active', 'trialing', 'past_due'].includes(subscription.status)
    ) {
      throw new ConflictException(
        'A Stripe subscription already exists for SMS alerts. Resume alerts or manage billing instead of checking out again.',
      );
    }

    subscription = subscription || this.subscriptionsRepo.create({ userId, phone });
    subscription.phone = phone;
    // Pro-included activation: no separate Stripe subscription — the
    // entitlement rides on the member's Settle Pro status, re-verified in
    // the hourly sweep. Consent record is identical to the paid-checkout era.
    subscription.status = 'active';
    subscription.consentAt = new Date();
    subscription.consentIp = (ipAddress || '').slice(0, 80) || undefined;
    subscription.consentText = SMS_ALERTS_CONSENT_TEXT;
    subscription.alertsEnabled = true;
    subscription.optedOutAt = undefined;
    subscription.optOutKeyword = undefined;
    subscription.billingReviewNeeded = false;
    subscription.canceledAt = undefined;
    subscription.startedAt = subscription.startedAt || new Date();
    await this.subscriptionsRepo.save(subscription);
    await this.recordServiceEvent(userId, 'pro_included_activation', `pro_activation:${subscription.id}:${Date.now()}`);

    return { activated: true, included: 'settle_pro' };
  }

  /** Product-level disable. Billing cancellation remains in the Stripe billing portal. */
  async disable(userId: string) {
    const subscription = await this.subscriptionsRepo.findOne({ where: { userId } });
    if (!subscription) throw new NotFoundException('SMS alert subscription not found');
    subscription.alertsEnabled = false;
    subscription.optedOutAt = subscription.optedOutAt || new Date();
    subscription.optOutKeyword = subscription.optOutKeyword || 'MANUAL';
    // Keep `status` as the Stripe billing state. `alertsEnabled`/`optedOutAt`
    // are the product entitlement switches; conflating them would hide an
    // active paid subscription and make duplicate checkout possible.
    await this.subscriptionsRepo.save(subscription);
    await this.recordServiceEvent(userId, 'manual_disable', `manual_disable:${subscription.id}:${Date.now()}`);
    return {
      disabled: true,
      message: 'SMS alerts are disabled. Manage or cancel billing through the Stripe billing portal.',
    };
  }

  /**
   * Resume an already-paid subscription after a product-level disable. This is
   * a fresh affirmative consent record and intentionally does not create a new
   * Stripe subscription.
   */
  async resume(userId: string, input: { consent?: boolean }, ipAddress?: string) {
    if (!input?.consent) {
      throw new BadRequestException('Express consent is required before SMS alerts can be resumed.');
    }
    const subscription = await this.subscriptionsRepo.findOne({ where: { userId } });
    if (!subscription) {
      throw new NotFoundException('No SMS alert subscription exists to resume.');
    }
    if (subscription.stripeSubscriptionId) {
      if (!['active', 'trialing'].includes(subscription.status)) {
        throw new ConflictException('The Stripe subscription is not active. Manage billing before resuming alerts.');
      }
    } else {
      // Pro-included alerts: entitlement rides on Settle Pro, re-checked here.
      const proEntitled = await this.disputeProService.entitled(userId);
      if (!proEntitled) {
        throw new ConflictException('SMS deadline reminders are included with Settle Pro. Resubscribe to Pro to resume them.');
      }
      subscription.status = 'active';
    }
    subscription.consentAt = new Date();
    subscription.consentIp = (ipAddress || '').slice(0, 80) || undefined;
    subscription.consentText = SMS_ALERTS_CONSENT_TEXT;
    subscription.alertsEnabled = true;
    subscription.optedOutAt = undefined;
    subscription.optOutKeyword = undefined;
    subscription.billingReviewNeeded = false;
    await this.subscriptionsRepo.save(subscription);
    return { enabled: true, message: 'SMS alerts are active again.' };
  }

  /** STOP/STOPALL inbound handler used by the Telnyx SMS webhook. */
  async handleInboundMessage(payload: Record<string, any>): Promise<void> {
    const rawText = String(payload?.text || payload?.body || '').trim().toLowerCase();
    const words = rawText.split(/[^a-z]+/).filter(Boolean);
    const compact = rawText.replace(/[^a-z]/g, '');
    const isOptOut = words.some((word) => STOP_KEYWORDS.has(word)) || STOP_KEYWORDS.has(compact);
    if (!isOptOut) return;
    const text = words.find((word) => STOP_KEYWORDS.has(word)) || compact;

    const fromValue = payload?.from;
    const fromPhone = normalizePhoneNumber(
      typeof fromValue === 'string' ? fromValue : fromValue?.phone_number || fromValue?.phoneNumber,
    );
    if (!fromPhone) {
      this.logger.warn('STOP webhook received without a parseable sender phone number');
      return;
    }

    const candidates = await this.subscriptionsRepo.find({
      where: { status: In(['active', 'trialing', 'past_due', 'pending_checkout', 'disabled']) },
    });
    const matches = candidates.filter((sub) => lastTenDigits(sub.phone) === lastTenDigits(fromPhone));
    if (!matches.length) {
      this.logger.log(`STOP received for ${fromPhone}, but no SMS-alert subscription matches`);
      return;
    }

    const now = new Date();
    for (const subscription of matches) {
      subscription.alertsEnabled = false;
      subscription.status = 'opted_out';
      subscription.optedOutAt = now;
      subscription.optOutKeyword = text.toUpperCase();
      subscription.billingReviewNeeded = true;
      await this.subscriptionsRepo.save(subscription);
      const messageId = String(payload?.id || payload?.message_id || `${fromPhone}:${now.getTime()}`);
      await this.recordServiceEvent(
        subscription.userId,
        'opt_out',
        `inbound_stop:${messageId}`,
        messageId,
      );
      this.logger.warn(
        `SMS alerts STOP honored for user ${subscription.userId}; billing review flag set for Stripe subscription ${subscription.stripeSubscriptionId || 'none'}`,
      );
    }
  }

  /**
   * Hourly idempotent alert sweep. `@nestjs/schedule` is already the repo's
   * scheduling pattern (credit-monitoring uses the same decorator).
   */
  @Cron('12 * * * *')
  async processAlertSweep(): Promise<void> {
    if (this.sweepRunning) return;
    this.sweepRunning = true;
    try {
      if (!this.configured.telnyxConfigured) return;

      const subscriptions = await this.subscriptionsRepo.find({
        where: { alertsEnabled: true, status: In(['active', 'trialing']) },
      });
      if (!subscriptions.length) return;
      // Never keep texting a tombstoned account even if billing/webhook cleanup lags.
      const liveUsers = await this.usersRepo.find({
        where: { id: In(subscriptions.map((sub) => sub.userId)), deletedAt: IsNull() },
        select: ['id'],
      });
      const liveUserIds = new Set(liveUsers.map((user) => user.id));
      const deliverableSubscriptions = subscriptions.filter((sub) => liveUserIds.has(sub.userId));
      if (!deliverableSubscriptions.length) return;
      // Pro-included rows carry no Stripe subscription — their entitlement is
      // the member's live Settle Pro status. Re-verify each sweep and switch
      // delivery off when Pro lapses (billing-source rows are unaffected).
      for (const sub of deliverableSubscriptions) {
        if (sub.stripeSubscriptionId) continue;
        const stillEntitled = await this.disputeProService.entitled(sub.userId);
        if (!stillEntitled) {
          sub.alertsEnabled = false;
          sub.status = 'canceled';
          sub.canceledAt = new Date();
          await this.subscriptionsRepo.save(sub);
          await this.recordServiceEvent(sub.userId, 'pro_lapsed_disable', `pro_lapsed:${sub.id}:${Date.now()}`);
        }
      }
      const activeSubscriptions = deliverableSubscriptions.filter((sub) => sub.alertsEnabled);
      if (!activeSubscriptions.length) return;
      deliverableSubscriptions.length = 0;
      deliverableSubscriptions.push(...activeSubscriptions);
      const byUser = new Map(deliverableSubscriptions.map((sub) => [sub.userId, sub]));
      const rounds = await this.roundsRepo.find({
        where: { status: DisputeRoundStatus.SENT },
        order: { responseDeadline: 'ASC' },
        take: 500,
      });
      const now = new Date();

      for (const round of rounds) {
        const subscription = byUser.get(round.userId);
        if (!subscription || !round.responseDeadline || !round.sentAt) continue;
        const deadline = new Date(round.responseDeadline);
        const sentAt = new Date(round.sentAt);
        const msLeft = deadline.getTime() - now.getTime();
        const deadlineText = formatDate(deadline);

        // Milestone confirmation: once, near the time the round is marked sent.
        if (now.getTime() - sentAt.getTime() <= 2 * DAY_MS) {
          await this.sendDeduped(
            subscription,
            'round_sent',
            `round_sent:${round.id}`,
            `Settle: Dispute round ${round.roundNumber} is marked sent. The bureau response window currently ends ${deadlineText}. This is a factual deadline reminder, not an outcome prediction. Reply STOP to opt out.`,
          );
        }

        // T-5 reminder. If the job was down, this can truthfully send late
        // inside the five-day window using the actual remaining day count.
        if (msLeft > DAY_MS && msLeft <= 5 * DAY_MS) {
          const days = Math.ceil(msLeft / DAY_MS);
          await this.sendDeduped(
            subscription,
            'deadline_t5',
            `deadline_t5:${round.id}`,
            `Settle: Bureau response window for dispute round ${round.roundNumber} closes in ${days} day${days === 1 ? '' : 's'} (${deadlineText}). Watch your mail/portal and record any response. Reply STOP to opt out.`,
          );
        }

        // T-1 reminder.
        if (msLeft > 0 && msLeft <= DAY_MS) {
          await this.sendDeduped(
            subscription,
            'deadline_t1',
            `deadline_t1:${round.id}`,
            `Settle: Bureau response window for dispute round ${round.roundNumber} closes by ${deadlineText}. Check your mail/portal and record what you received. Reply STOP to opt out.`,
          );
        }

        // One post-deadline nudge only when no terminal outcome has been recorded.
        if (msLeft < 0) {
          const hasOutcome = await this.roundHasRecordedOutcome(round.userId, round.id);
          if (!hasOutcome) {
            await this.sendDeduped(
              subscription,
              'outcome_nudge',
              `outcome_nudge:${round.id}`,
              `Settle: The bureau response window for dispute round ${round.roundNumber} has passed. Check your mail/portal and record whether a response arrived. This is a status reminder only. Reply STOP to opt out.`,
            );
          }
        }
      }
    } catch (err) {
      this.logger.error(
        `SMS alert sweep failed: ${err instanceof Error ? err.message : String(err)}`,
        err instanceof Error ? err.stack : undefined,
      );
    } finally {
      this.sweepRunning = false;
    }
  }

  private async roundHasRecordedOutcome(userId: string, roundId: string): Promise<boolean> {
    const letters = await this.lettersRepo.find({ where: { userId, roundId } });
    const itemIds = [...new Set(letters.map((letter) => letter.itemId).filter(Boolean))];
    if (!itemIds.length) return false;
    const items = await this.itemsRepo.find({ where: { userId, id: In(itemIds) } });
    return items.some((item) => TERMINAL_ITEM_STATUSES.includes(item.status));
  }

  /**
   * Reserve the dedupe key before sending. If insertion loses the unique-key
   * race, no SMS is attempted. Failed sends stay failed rather than risking a
   * double-text from a retry after an ambiguous Telnyx timeout.
   */
  private async sendDeduped(
    subscription: SmsAlertSubscription,
    type: string,
    dedupeKey: string,
    text: string,
  ): Promise<boolean> {
    let log: SmsAlertLog;
    try {
      log = await this.logsRepo.save(
        this.logsRepo.create({
          userId: subscription.userId,
          type,
          dedupeKey,
          status: 'sending',
        }),
      );
    } catch (err: any) {
      if (err?.code === '23505') return false;
      throw err;
    }

    const result = await this.telnyx.sendSMS(subscription.phone, text);
    if (result.success) {
      log.status = 'sent';
      log.sentAt = new Date();
      log.telnyxMessageId = result.messageId;
      log.error = undefined;
      await this.logsRepo.save(log);
      return true;
    }

    log.status = 'failed';
    log.error = result.error || 'Telnyx send failed';
    await this.logsRepo.save(log);
    this.logger.warn(`SMS alert ${dedupeKey} failed for user ${subscription.userId}: ${log.error}`);
    return false;
  }

  private async recordServiceEvent(
    userId: string,
    type: 'opt_out' | 'manual_disable' | 'pro_included_activation' | 'pro_lapsed_disable',
    dedupeKey: string,
    telnyxMessageId?: string,
  ): Promise<void> {
    try {
      await this.logsRepo.save(
        this.logsRepo.create({
          userId,
          type,
          dedupeKey,
          telnyxMessageId,
          status: type === 'opt_out' ? 'received' : 'sent',
          sentAt: new Date(),
        }),
      );
    } catch (err: any) {
      if (err?.code !== '23505') throw err;
    }
  }
}
