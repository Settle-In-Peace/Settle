import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Stripe from 'stripe';
import { ProvidersService } from '../providers/providers.service';
import { Provider } from '../entities/provider.entity';
import { Lead } from '../entities/lead.entity';
import { User } from '../entities/user.entity';
import { CoachingSubscription } from '../entities/coaching-subscription.entity';
import { SmsAlertSubscription } from '../sms-alerts/entities/sms-alert-subscription.entity';
import { DisputeProSubscription } from '../dispute-pro/entities/dispute-pro-subscription.entity';
import { PartnerSubscription } from '../referral-partners/entities/partner-subscription.entity';
import { Org } from '../seats/org.entity';
import { SeatPlan } from '../seats/seat-plan.entity';
import { EmailService } from '../email/email.service';
import { CloseFlowService } from '../close-flow/close-flow.service';
import { SiCreditsService } from '../si-credits/si-credits.service';

export interface CreditPackage {
  credits: number;
  amount: number; // in dollars
  label: string;
}

export const CREDIT_PACKAGES: CreditPackage[] = [
  { credits: 500, amount: 50, label: 'Starter' },
  { credits: 1000, amount: 90, label: 'Professional' },
  { credits: 2500, amount: 200, label: 'Business' },
  { credits: 5000, amount: 350, label: 'Enterprise' },
];

export interface ProviderSubscriptionTier {
  id: string; // starter, growth, scale
  label: string;
  priceMonthly: number; // in dollars
  seats: number;
  priceEnvVar: string; // env var holding the Stripe price ID
}

export const PROVIDER_SUBSCRIPTION_TIERS: ProviderSubscriptionTier[] = [
  { id: 'marketplace_seat_founding', label: 'Marketplace Seat — Founding (locked 12 mo)', priceMonthly: 99, seats: 1, priceEnvVar: 'STRIPE_PRICE_PROVIDER_SEAT_FOUNDING' },
  { id: 'marketplace_seat', label: 'Marketplace Seat', priceMonthly: 199, seats: 1, priceEnvVar: 'STRIPE_PRICE_PROVIDER_SEAT' },
  { id: 'starter', label: 'Starter', priceMonthly: 500, seats: 5, priceEnvVar: 'STRIPE_PRICE_PROVIDER_STARTER' },
  { id: 'growth', label: 'Growth', priceMonthly: 1000, seats: 15, priceEnvVar: 'STRIPE_PRICE_PROVIDER_GROWTH' },
  { id: 'scale', label: 'Scale', priceMonthly: 2500, seats: 50, priceEnvVar: 'STRIPE_PRICE_PROVIDER_SCALE' },
];

// Attorney directory flat-rate placements (advertising only — never per-lead).
const DIRECTORY_TIERS = [
  { id: 'featured', label: 'Featured', priceMonthly: 149, priceEnvVar: 'STRIPE_PRICE_DIRECTORY_FEATURED' },
  { id: 'founding', label: 'Founding Featured', priceMonthly: 75, priceEnvVar: 'STRIPE_PRICE_DIRECTORY_FOUNDING' },
  { id: 'exclusive', label: 'City Exclusive', priceMonthly: 299, priceEnvVar: 'STRIPE_PRICE_DIRECTORY_EXCLUSIVE' },
];

@Injectable()
export class StripeService {
  private readonly logger = new Logger(StripeService.name);
  private stripeClient?: Stripe;

  /**
   * Lazily built Stripe client — env-only (no literal fallback).
   * Fails closed with a clear error when STRIPE_SECRET_KEY is unset.
   */
  private get stripe(): Stripe {
    const key = this.configService.get<string>('STRIPE_SECRET_KEY');
    if (!key) {
      throw new BadRequestException('STRIPE_SECRET_KEY is not configured');
    }
    if (!this.stripeClient) {
      this.stripeClient = new Stripe(key, { apiVersion: '2026-06-24.dahlia' });
    }
    return this.stripeClient;
  }

  constructor(
    private configService: ConfigService,
    private providersService: ProvidersService,
    private emailService: EmailService,
    @InjectRepository(Lead)
    private leadsRepository: Repository<Lead>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Provider)
    private providersRepository: Repository<Provider>,
    @InjectRepository(CoachingSubscription)
    private coachingSubscriptionsRepository: Repository<CoachingSubscription>,
    @InjectRepository(SmsAlertSubscription)
    private smsAlertSubscriptionsRepository: Repository<SmsAlertSubscription>,
    @InjectRepository(DisputeProSubscription)
    private disputeProSubscriptionsRepository: Repository<DisputeProSubscription>,
    @InjectRepository(PartnerSubscription)
    private partnerSubscriptionsRepository: Repository<PartnerSubscription>,
    @InjectRepository(Org)
    private orgsRepository: Repository<Org>,
    private closeFlow: CloseFlowService,
    private siCredits: SiCreditsService,
  ) {
    if (!this.configService.get<string>('STRIPE_SECRET_KEY')) {
      this.logger.error('STRIPE_SECRET_KEY is not set — Stripe calls will fail until it is configured in environment variables.');
    }
  }

  // ---------------------------------------------------------------------------
  // Customer management
  // ---------------------------------------------------------------------------

  async createCustomer(email: string): Promise<string> {
    const customer = await this.stripe.customers.create({ email });
    return customer.id;
  }

  private async ensureProviderCustomer(provider: Provider): Promise<string> {
    if (provider.stripeCustomerId) return provider.stripeCustomerId;
    const customerId = await this.createCustomer(provider.email);
    await this.providersService.updateBillingFields(provider.id, { stripeCustomerId: customerId });
    return customerId;
  }

  private async ensureUserCustomer(user: User): Promise<string> {
    if (user.stripeCustomerId) return user.stripeCustomerId;
    const customerId = await this.createCustomer(user.email);
    await this.usersRepository.update(user.id, { stripeCustomerId: customerId });
    return customerId;
  }

  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // SI credit packs — one-time checkout → webhook → shared-gateway topup.
  // Packs live in SiCreditsService ($5/$20/$50 → 500/2000/5000 credits).
  // ---------------------------------------------------------------------------

  async createSiCreditsCheckoutSession(
    userId: string,
    packId: string,
  ): Promise<Stripe.Checkout.Session> {
    const pack = this.siCredits.getPack(packId);
    if (!pack) {
      throw new BadRequestException(`Unknown SI credit pack "${packId}".`);
    }
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    return this.stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${pack.credits} SI Credits — ${pack.name}`,
              description: `Prepaid SI credits for Settle SI features (metered at the shared gateway).`,
            },
            unit_amount: Math.round(pack.priceUsd * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        type: 'si_credit_pack',
        userId,
        packId: pack.id,
        credits: pack.credits.toString(),
      },
      success_url: `${frontendUrl}/credits?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/credits?checkout=cancelled`,
    });
  }

  // Pay-per-lead credit packages (existing, kept for backward compatibility)
  // ---------------------------------------------------------------------------

  async createCheckoutSession(
    providerId: string,
    credits: number,
    amount: number,
  ): Promise<Stripe.Checkout.Session> {
    const provider = await this.providersService.getProviderById(providerId);
    const customerId = await this.ensureProviderCustomer(provider as Provider);

    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    const session = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      customer: customerId,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${credits} Lead Credits`,
              description: `Purchase of ${credits} lead credits for the Settle marketplace.`,
            },
            unit_amount: amount * 100, // Stripe expects cents
          },
          quantity: 1,
        },
      ],
      metadata: {
        providerId,
        type: 'credit_package',
        credits: credits.toString(),
        amount: amount.toString(),
      },
      success_url: `${frontendUrl}/portal/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/portal/billing/cancel`,
    });

    return session;
  }

  /** Flat-rate directory placement checkout (featured/founding/exclusive). */
  async createDirectoryCheckoutSession(
    providerId: string,
    tierId: string,
    city?: string,
  ): Promise<Stripe.Checkout.Session> {
    const tier = DIRECTORY_TIERS.find((t) => t.id === tierId);
    if (!tier) {
      throw new BadRequestException(
        `Invalid directory tier. Available: ${DIRECTORY_TIERS.map((t) => t.id).join(', ')}`,
      );
    }
    const priceId = this.configService.get<string>(tier.priceEnvVar);
    if (!priceId) {
      throw new BadRequestException(
        `Stripe price ID not configured for directory tier "${tier.id}" (env var ${tier.priceEnvVar}).`,
      );
    }
    const provider = await this.providersService.getProviderById(providerId);

    // Exclusive is scoped to exactly one city. Default to the provider's own
    // listing city; an explicit param lets multi-city firms pick. Scarcity must
    // be real or the product copy is deceptive — refuse checkout when taken.
    const scopeCity = (city || provider.city || '').trim();
    if (tier.id === 'exclusive') {
      if (!scopeCity) {
        throw new BadRequestException(
          'A city is required for City Exclusive placement. Set your listing city first.',
        );
      }
      const holder = await this.providersService.getExclusiveHolder(scopeCity);
      if (holder && holder.id !== providerId) {
        throw new BadRequestException(
          `City Exclusive for ${scopeCity} is currently taken. Featured placement is available, or check back when the exclusive lapses.`,
        );
      }
    }

    const customerId = await this.ensureProviderCustomer(provider as Provider);
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';
    return this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: {
        type: 'directory_listing',
        providerId,
        tier: tier.id,
        city: scopeCity,
      },
      subscription_data: {
        metadata: { type: 'directory_listing', providerId, tier: tier.id, city: scopeCity },
      },
      success_url: `${frontendUrl}/portal/listing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/portal/listing/cancel`,
    });
  }

  // ---------------------------------------------------------------------------
  // Pay-per-lead purchasing — buy an individual lead via Stripe Checkout
  // ---------------------------------------------------------------------------

  async createLeadCheckoutSession(leadId: string, providerId: string): Promise<Stripe.Checkout.Session> {
    const lead = await this.leadsRepository.findOne({ where: { id: leadId } });
    if (!lead) throw new NotFoundException('Lead not found');
    if (lead.status !== 'available') throw new BadRequestException('Lead is no longer available');

    const provider = await this.providersService.getProviderById(providerId);
    const customerId = await this.ensureProviderCustomer(provider as Provider);

    // Compute the sale price (in dollars) using the same tiering as LeadsService
    const price = this.calculateLeadPrice(lead);

    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    const session = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      customer: customerId,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `Lead: ${lead.firstName} ${lead.lastName.charAt(0)}. — ${lead.state}`,
              description: `Exclusive lead purchase. Total debt: $${Number(lead.totalDebt).toLocaleString()}.`,
            },
            unit_amount: Math.round(price * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        type: 'lead_purchase',
        leadId,
        providerId,
        salePrice: price.toString(),
      },
      success_url: `${frontendUrl}/portal/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/portal/billing/cancel`,
    });

    return session;
  }


  // ---------------------------------------------------------------------------
  // Provider subscription billing — monthly marketplace seat plans
  // ---------------------------------------------------------------------------

  async createProviderSubscriptionSession(
    providerId: string,
    tierId: string,
  ): Promise<Stripe.Checkout.Session> {
    const tier = PROVIDER_SUBSCRIPTION_TIERS.find((t) => t.id === tierId);
    if (!tier) {
      throw new BadRequestException(
        `Invalid subscription tier. Available: ${PROVIDER_SUBSCRIPTION_TIERS.map((t) => t.id).join(', ')}`,
      );
    }

    const priceId = this.configService.get<string>(tier.priceEnvVar);
    if (!priceId) {
      throw new BadRequestException(
        `Stripe price ID not configured for tier "${tier.id}" (env var ${tier.priceEnvVar}).`,
      );
    }

    const provider = await this.providersService.getProviderById(providerId);
    const customerId = await this.ensureProviderCustomer(provider as Provider);

    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    const session = await this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: {
        type: 'provider_subscription',
        providerId,
        tier: tier.id,
        seats: tier.seats.toString(),
      },
      subscription_data: {
        trial_period_days: 30,
        metadata: {
          type: 'provider_subscription',
          providerId,
          tier: tier.id,
          seats: tier.seats.toString(),
        },
      },
      success_url: `${frontendUrl}/portal/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/portal/billing/cancel`,
    });

    return session;
  }


  // ---------------------------------------------------------------------------
  // SMS dispute alerts — flat monthly consumer add-on. The Stripe Price object
  // is intentionally env-configured (STRIPE_PRICE_SMS_ALERTS); no inline price
  // is created here because production billing objects are lead-controlled.
  // ---------------------------------------------------------------------------

  async createSmsAlertsCheckoutSession(
    user: User,
    phone: string,
  ): Promise<Stripe.Checkout.Session> {
    const priceId = this.configService.get<string>('STRIPE_PRICE_SMS_ALERTS');
    if (!priceId) {
      throw new BadRequestException(
        'Stripe price ID not configured for SMS alerts (env var STRIPE_PRICE_SMS_ALERTS).',
      );
    }
    const userId = user.id;
    if (!userId) throw new BadRequestException('Authenticated user ID is required');
    const dbUser = (await this.usersRepository.findOne({ where: { id: userId } })) ?? user;
    const customerId = await this.ensureUserCustomer(dbUser);
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    return this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: {
        type: 'sms_alerts_subscription',
        userId,
        phone,
      },
      subscription_data: {
        metadata: {
          type: 'sms_alerts_subscription',
          userId,
          phone,
        },
      },
      success_url: `${frontendUrl}/dashboard/disputes?sms_alerts=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/dashboard/disputes?sms_alerts=cancelled`,
    });
  }


  // ---------------------------------------------------------------------------
  // Dispute Pro — flat monthly consumer software subscription (round 2+
  // escalation letters, unlimited correspondence analysis). Price object is
  // env-configured (STRIPE_PRICE_DISPUTE_PRO); no outcome-contingent fees.
  // ---------------------------------------------------------------------------

  async createDisputeProCheckoutSession(user: User): Promise<Stripe.Checkout.Session> {
    const priceId = this.configService.get<string>('STRIPE_PRICE_DISPUTE_PRO');
    if (!priceId) {
      throw new BadRequestException(
        'Stripe price ID not configured for Dispute Pro (env var STRIPE_PRICE_DISPUTE_PRO).',
      );
    }
    const userId = user.id;
    if (!userId) throw new BadRequestException('Authenticated user ID is required');
    const dbUser = (await this.usersRepository.findOne({ where: { id: userId } })) ?? user;
    const customerId = await this.ensureUserCustomer(dbUser);
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    return this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: {
        type: 'dispute_pro_subscription',
        userId,
      },
      subscription_data: {
        metadata: {
          type: 'dispute_pro_subscription',
          userId,
        },
      },
      success_url: `${frontendUrl}/dashboard/disputes?dispute_pro=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/dashboard/disputes?dispute_pro=cancelled`,
    });
  }

  /**
   * Partner visibility subscription — flat monthly software subscription
   * unlocking the boomerang-pipeline dashboard. LEGAL INVARIANT: the price
   * never varies with referral counts or consumer outcomes (flat-rate only,
   * CROA/TSR posture). Amount lives in Stripe price PARTNER_SUB_PRICE_ID —
   * no hardcoded amounts here.
   */
  async createPartnerSubscriptionCheckoutSession(user: User): Promise<Stripe.Checkout.Session> {
    const priceId = this.configService.get<string>('PARTNER_SUB_PRICE_ID');
    if (!priceId) {
      throw new BadRequestException(
        'Stripe price ID not configured for partner subscriptions (env var PARTNER_SUB_PRICE_ID).',
      );
    }
    const userId = user.id;
    if (!userId) throw new BadRequestException('Authenticated user ID is required');
    const dbUser = (await this.usersRepository.findOne({ where: { id: userId } })) ?? user;
    const customerId = await this.ensureUserCustomer(dbUser);
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    return this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: {
        type: 'partner_subscription',
        userId,
      },
      subscription_data: {
        metadata: {
          type: 'partner_subscription',
          userId,
        },
      },
      success_url: `${frontendUrl}/partners/dashboard?partner_sub=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}/partners/dashboard?partner_sub=cancelled`,
    });
  }

  // ---------------------------------------------------------------------------
  // DaaS seat subscriptions — per-seat org licensing (collection agencies)
  // ---------------------------------------------------------------------------

  private async ensureOrgCustomer(org: Org): Promise<string> {
    if (org.stripeCustomerId) return org.stripeCustomerId;
    const email = org.billingEmail || `org-${org.id}@seat-billing.settleinpeace.com`;
    const customer = await this.stripe.customers.create({
      email,
      name: org.name,
      metadata: { orgId: org.id },
    });
    await this.orgsRepository.update(org.id, { stripeCustomerId: customer.id });
    return customer.id;
  }

  /**
   * Per-seat subscription checkout — quantity = number of seats on the
   * chosen plan. Uses inline recurring price_data so no dashboard price
   * objects are required (plans live in the seat_plans table).
   */
  async createSeatCheckoutSession(
    org: Org,
    plan: SeatPlan,
    seats: number,
    returnUrl?: string,
  ): Promise<Stripe.Checkout.Session> {
    const customerId = await this.ensureOrgCustomer(org);
    const frontendUrl =
      returnUrl ||
      `${this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025'}/dashboard/org`;

    return this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `Settle DaaS — ${plan.name} seat`,
              description: `Dialer-as-a-Software seat license (${plan.includedMinutes < 0 ? 'unlimited' : plan.includedMinutes} included min/seat/mo)`,
            },
            unit_amount: plan.priceCents,
            recurring: { interval: 'month', interval_count: 1 },
          },
          quantity: seats,
        },
      ],
      metadata: {
        type: 'seat_subscription',
        orgId: org.id,
        planCode: plan.code,
        seats: seats.toString(),
      },
      subscription_data: {
        metadata: {
          type: 'seat_subscription',
          orgId: org.id,
          planCode: plan.code,
          seats: seats.toString(),
        },
      },
      success_url: `${frontendUrl}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}?checkout=cancel`,
    });
  }

  async createOrgBillingPortalSession(org: Org): Promise<Stripe.BillingPortal.Session> {
    if (!org.stripeCustomerId) {
      throw new BadRequestException('No billing account found. Please purchase seats first.');
    }
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';
    return this.stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${frontendUrl}/dashboard/org`,
    });
  }

  // ---------------------------------------------------------------------------
  // Billing portal — let customers manage their subscription
  // ---------------------------------------------------------------------------

  async createProviderBillingPortalSession(providerId: string): Promise<Stripe.BillingPortal.Session> {
    const provider = await this.providersService.getProviderById(providerId);
    const customerId = provider.stripeCustomerId;
    if (!customerId) {
      throw new BadRequestException('No billing account found. Please start a subscription first.');
    }

    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    return this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${frontendUrl}/portal/billing`,
    });
  }

  async createCoachingBillingPortalSession(userId: string): Promise<Stripe.BillingPortal.Session> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    let customerId = user.stripeCustomerId;
    if (!customerId) {
      // Subscribers who checked out via the old customer_email path never got
      // a stored customer id — recover it from Stripe by email so they can
      // still reach the billing portal to cancel/manage.
      const found = await this.stripe.customers.list({ email: user.email, limit: 1 });
      customerId = found.data[0]?.id;
      if (customerId) {
        await this.usersRepository.update(user.id, { stripeCustomerId: customerId });
      }
    }
    if (!customerId) {
      throw new BadRequestException('No billing account found. Please start a subscription first.');
    }

    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';

    return this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${frontendUrl}/coaching`,
    });
  }

  // ---------------------------------------------------------------------------
  // Webhook handling
  // ---------------------------------------------------------------------------

  verifyWebhookSignature(payload: Buffer, signature: string): Stripe.Event {
    const webhookSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      if (process.env.NODE_ENV === 'production') {
        throw new BadRequestException('STRIPE_WEBHOOK_SECRET is not configured');
      }
      this.logger.error('STRIPE_WEBHOOK_SECRET is not set — webhook signature verification cannot succeed.');
      throw new BadRequestException('Webhook secret is not configured');
    }

    const secretKey = this.configService.get<string>('STRIPE_SECRET_KEY');
    if (!secretKey) {
      throw new BadRequestException('STRIPE_SECRET_KEY is not configured');
    }

    const stripe = new Stripe(secretKey, {
      apiVersion: '2026-06-24.dahlia',
    });

    try {
      return stripe.webhooks.constructEvent(payload, signature, webhookSecret);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Webhook signature verification failed: ${message}`);
      throw new BadRequestException('Webhook signature verification failed');
    }
  }

  async handleWebhookEvent(event: Stripe.Event): Promise<void> {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session;
        await this.handleCheckoutCompleted(session);
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        await this.handleSubscriptionUpdated(subscription);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        await this.handleSubscriptionDeleted(subscription);
        break;
      }

      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.metadata?.close_flow === '1') {
          await this.closeFlow.expireSession(session);
        }
        break;
      }

      case 'checkout.session.async_payment_failed':
      case 'payment_intent.payment_failed': {
        this.logger.warn(`Payment failed for event ${event.id}`);
        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        await this.handleInvoicePaymentFailed(invoice);
        break;
      }

      default:
        this.logger.log(`Unhandled Stripe event type: ${event.type}`);
    }
  }

  private async handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    // Shared close-flow checkouts carry metadata.close_flow='1' — hand them
    // to the shared fulfiller (flips nurture_sequences → paid, stamps the
    // lead's matchFeePaidAt, alerts the owner) and stop here.
    if (session.metadata?.close_flow === '1') {
      await this.closeFlow.fulfillSession(session);
      return;
    }

    const type = session.metadata?.type;

    // One-time payment fulfillments must never run on an unpaid session.
    // Async payment methods (bank debits etc.) complete the session with
    // payment_status='unpaid' and settle later via
    // checkout.session.async_payment_succeeded — granting on the first
    // event would hand out value before money arrives.
    const unpaidOneTime =
      session.mode === 'payment' && session.payment_status !== 'paid';

    switch (type) {
      case 'credit_package': {
        if (unpaidOneTime) {
          this.logger.log(`credit_package session ${session.id} unpaid — awaiting async settlement`);
          break;
        }
        const providerId = session.metadata?.providerId;
        const credits = parseInt(session.metadata?.credits || '0', 10);
        if (!providerId || credits <= 0) {
          this.logger.warn(`credit_package checkout missing metadata: ${JSON.stringify(session.metadata)}`);
          break;
        }
        // Idempotency: Stripe redelivers events (retries, dashboard resend).
        // The creditBalance increment is unconditional, so mark the session
        // itself — re-fetch to get the latest metadata rather than trusting
        // the event snapshot.
        try {
          const fresh = await this.stripe.checkout.sessions.retrieve(session.id);
          if (fresh.metadata?.credits_granted === '1') {
            this.logger.log(`credit_package session ${session.id} already granted — skipping duplicate delivery`);
            break;
          }
        } catch (err) {
          // If we can't verify dedup state, still fulfill — the failure mode
          // of skipping a real grant is worse than a rare double-credit.
          this.logger.warn(`credit dedup check failed for ${session.id}: ${err instanceof Error ? err.message : err}`);
        }
        await this.providersService.addCredit(providerId, credits);
        try {
          await this.stripe.checkout.sessions.update(session.id, {
            metadata: { ...session.metadata, credits_granted: '1' },
          });
        } catch (err) {
          this.logger.warn(`could not mark credit session ${session.id} granted: ${err instanceof Error ? err.message : err}`);
        }
        this.logger.log(`Added ${credits} credits to provider ${providerId}`);
        break;
      }

      case 'si_credit_pack': {
        if (unpaidOneTime) {
          this.logger.log(`si_credit_pack session ${session.id} unpaid — awaiting async settlement`);
          break;
        }
        const userId = session.metadata?.userId;
        const credits = parseInt(session.metadata?.credits || '0', 10);
        const packId = session.metadata?.packId || 'unknown';
        if (!userId || credits <= 0) {
          this.logger.warn(`si_credit_pack checkout missing metadata: ${JSON.stringify(session.metadata)}`);
          break;
        }
        // Idempotency: same session-metadata dedup as credit_package — Stripe
        // redelivers events; mark the session after the gateway grant lands.
        try {
          const fresh = await this.stripe.checkout.sessions.retrieve(session.id);
          if (fresh.metadata?.si_credits_granted === '1') {
            this.logger.log(`si_credit_pack session ${session.id} already granted — skipping duplicate delivery`);
            break;
          }
        } catch (err) {
          this.logger.warn(`si_credit_pack dedup check failed for ${session.id}: ${err instanceof Error ? err.message : err}`);
        }
        const result = await this.siCredits.topUp(
          userId,
          credits,
          `settle SI credit pack ${packId}`,
          `stripe:${session.id}`,
        );
        try {
          await this.stripe.checkout.sessions.update(session.id, {
            metadata: { ...session.metadata, si_credits_granted: '1' },
          });
        } catch (err) {
          this.logger.warn(`could not mark si_credit_pack session ${session.id} granted: ${err instanceof Error ? err.message : err}`);
        }
        this.logger.log(
          `Granted ${credits} SI credits to user ${userId} (pack ${packId}, balance ${result?.balance ?? 'unknown'})`,
        );
        break;
      }

      case 'lead_purchase': {
        if (unpaidOneTime) {
          this.logger.log(`lead_purchase session ${session.id} unpaid — awaiting async settlement`);
          break;
        }
        const leadId = session.metadata?.leadId;
        const providerId = session.metadata?.providerId;
        const salePrice = parseFloat(session.metadata?.salePrice || '0');
        if (leadId && providerId && salePrice > 0) {
          await this.fulfillLeadPurchase(leadId, providerId, salePrice);
        } else {
          this.logger.warn(`lead_purchase checkout missing metadata: ${JSON.stringify(session.metadata)}`);
        }
        break;
      }

      case 'provider_subscription': {
        // The subscription record is created by Stripe; the subscription.updated
        // event carries the authoritative status. Record the subscription id now.
        const providerId = session.metadata?.providerId;
        const tier = session.metadata?.tier;
        const seats = parseInt(session.metadata?.seats || '0', 10);
        if (providerId) {
          await this.providersService.updateBillingFields(providerId, {
            stripeSubscriptionId: session.subscription as string,
            subscriptionTier: tier,
            subscriptionSeats: seats || undefined,
            subscriptionType: 'marketplace_seat',
          });
          this.logger.log(`Provider ${providerId} subscribed to ${tier} tier`);
        }
        break;
      }

      case 'directory_listing': {
        const providerId = session.metadata?.providerId;
        const tier = session.metadata?.tier as 'founding' | 'featured' | 'exclusive' | undefined;
        const city = session.metadata?.city;
        if (providerId && tier) {
          // Authoritative exclusivity enforcement at grant time — the
          // pre-checkout check can race a simultaneous purchase. On conflict
          // do NOT activate; refunding is a money decision for a human, so
          // alert staff loudly instead of guessing.
          if (tier === 'exclusive' && city) {
            const holder = await this.providersService.getExclusiveHolder(city);
            if (holder && holder.id !== providerId) {
              this.logger.error(
                `EXCLUSIVE CONFLICT: provider ${providerId} paid for exclusive in "${city}" but ${holder.id} holds it. ` +
                  `Checkout session ${session.id} — needs staff review (refund or transfer).`,
              );
              try {
                await this.emailService.sendEmail(
                  'help@settleinpeace.com',
                  `[ACTION REQUIRED] Exclusive conflict in ${city}`,
                  `<p>Provider <b>${providerId}</b> completed checkout <code>${session.id}</code> for City Exclusive in <b>${city}</b>, ` +
                    `but provider <b>${holder.id}</b> already holds it. The purchase was NOT activated. ` +
                    `Refund or transfer the placement manually in Stripe.</p>`,
                );
              } catch (e) {
                this.logger.error(`Failed to send exclusive-conflict alert email: ${e}`);
              }
              break;
            }
          }
          const provider = await this.providersService.getProviderById(providerId);
          // Merge rather than replace regions — a firm holding exclusives in
          // two cities (two subscriptions) must not lose the first when the
          // second activates.
          const mergedRegions = city
            ? [...new Set([...(provider.featuredRegions || []), city])]
            : undefined;
          await this.providersService.updateBillingFields(providerId, {
            featuredTier: tier,
            listingActive: true,
            slug: provider.slug ?? undefined,
            ...(mergedRegions ? { featuredRegions: mergedRegions } : {}),
          });
          this.logger.log(`Provider ${providerId} activated directory tier ${tier}${city ? ` in ${city}` : ''}`);
        }
        break;
      }

      case 'seat_subscription': {
        // DaaS per-seat billing — grant the purchased seats to the org.
        const orgId = session.metadata?.orgId;
        const planCode = session.metadata?.planCode;
        const seats = parseInt(session.metadata?.seats || '0', 10);
        if (orgId && seats > 0) {
          await this.orgsRepository.update(orgId, {
            stripeSubscriptionId:
              typeof session.subscription === 'string' ? session.subscription : undefined,
            ...(typeof session.customer === 'string' ? { stripeCustomerId: session.customer } : {}),
            planCode,
            seatsPurchased: seats,
            subscriptionStatus: 'active',
          });
          this.logger.log(`Org ${orgId} subscribed: ${seats} x ${planCode} seats`);
        } else {
          this.logger.warn(`seat_subscription checkout missing metadata: ${JSON.stringify(session.metadata)}`);
        }
        break;
      }

      case 'coaching_subscription': {
        const userId = session.metadata?.userId;
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : undefined;
        if (!userId || !subscriptionId) {
          this.logger.warn(`coaching_subscription checkout missing metadata: ${JSON.stringify(session.metadata)}`);
          break;
        }

        const subscription = await this.stripe.subscriptions.retrieve(subscriptionId) as Stripe.Subscription;
        const status = subscription.status;
        const currentPeriodEnd = (subscription as any).current_period_end
          ? new Date((subscription as any).current_period_end * 1000)
          : undefined;
        await this.usersRepository.update(userId, {
          stripeSubscriptionId: subscriptionId,
          coachingSubscriptionStatus: status,
          coachingCurrentPeriodEnd: currentPeriodEnd,
          coachingCancelAtPeriodEnd: (subscription as any).cancel_at_period_end ?? false,
          // Persist the Stripe customer id so the billing portal works even
          // for sessions created before customer attachment was added.
          ...(typeof session.customer === 'string' ? { stripeCustomerId: session.customer } : {}),
        });
        await this.upsertCoachingSubscription(userId, subscriptionId, status, new Date());
        this.logger.log(`User ${userId} subscribed to coaching`);

        // Send coaching welcome email (respect notification preferences)
        try {
          const user = await this.usersRepository.findOne({ where: { id: userId } });
          if (user && user.emailNotifications !== false) {
            await this.emailService.sendCoachingWelcome(user);
          }
        } catch (err) {
          this.logger.error(`Failed to send coaching welcome email: ${err instanceof Error ? err.message : String(err)}`);
        }
        break;
      }

      case 'dispute_pro_subscription': {
        const userId = session.metadata?.userId;
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : undefined;
        if (!userId || !subscriptionId) {
          this.logger.warn(`dispute_pro_subscription checkout missing metadata: ${JSON.stringify(session.metadata)}`);
          break;
        }
        const subscription = await this.stripe.subscriptions.retrieve(subscriptionId) as Stripe.Subscription;
        await this.upsertDisputeProSubscription(userId, subscriptionId, subscription.status, new Date());
        if (typeof session.customer === 'string') {
          await this.usersRepository.update(userId, { stripeCustomerId: session.customer });
        }
        this.logger.log(`User ${userId} subscribed to Dispute Pro`);
        break;
      }

      case 'sms_alerts_subscription': {
        const userId = session.metadata?.userId;
        const phone = session.metadata?.phone;
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : undefined;
        if (!userId || !subscriptionId) {
          this.logger.warn(`sms_alerts_subscription checkout missing metadata: ${JSON.stringify(session.metadata)}`);
          break;
        }
        const subscription = await this.stripe.subscriptions.retrieve(subscriptionId) as Stripe.Subscription;
        await this.upsertSmsAlertSubscription(
          userId,
          subscriptionId,
          subscription.status,
          phone,
          new Date(),
        );
        if (typeof session.customer === 'string') {
          await this.usersRepository.update(userId, { stripeCustomerId: session.customer });
        }
        this.logger.log(`User ${userId} subscribed to SMS dispute alerts`);
        break;
      }

      case 'partner_subscription': {
        const userId = session.metadata?.userId;
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : undefined;
        if (!userId || !subscriptionId) {
          this.logger.warn(`partner_subscription checkout missing metadata: ${JSON.stringify(session.metadata)}`);
          break;
        }
        const subscription = await this.stripe.subscriptions.retrieve(subscriptionId) as Stripe.Subscription;
        await this.upsertPartnerSubscription(userId, subscriptionId, subscription.status, new Date());
        if (typeof session.customer === 'string') {
          await this.usersRepository.update(userId, { stripeCustomerId: session.customer });
        }
        this.logger.log(`User ${userId} subscribed to partner visibility`);
        break;
      }

      default:
        this.logger.warn(`checkout.session.completed with unknown/missing type: ${JSON.stringify(session.metadata)}`);
    }
  }

  private async handleSubscriptionUpdated(subscription: Stripe.Subscription): Promise<void> {
    const type = subscription.metadata?.type;

    if (type === 'directory_listing') {
      const providerId = subscription.metadata?.providerId;
      if (!providerId) return;
      const active = ['active', 'trialing'].includes(subscription.status);
      await this.providersService.updateBillingFields(providerId, {
        featuredUntil: (subscription as any).current_period_end
          ? new Date((subscription as any).current_period_end * 1000)
          : undefined,
        ...(active ? {} : { featuredTier: null }),
      });
      // Lapsed exclusive → first waitlisted firm gets a shot at the city.
      if (!active) {
        try {
          const provider = await this.providersService.getProviderById(providerId);
          for (const region of provider.featuredRegions || []) {
            await this.providersService.notifyExclusiveWaitlist(region);
          }
        } catch (e) {
          this.logger.warn(`waitlist notification failed for ${providerId}: ${e}`);
        }
      }
    }

    if (type === 'provider_subscription') {
      const providerId = subscription.metadata?.providerId;
      if (!providerId) return;
      const tier = subscription.metadata?.tier;
      const seats = parseInt(subscription.metadata?.seats || '0', 10);
      await this.providersService.updateBillingFields(providerId, {
        stripeSubscriptionId: subscription.id,
        subscriptionStatus: subscription.status,
        subscriptionTier: tier,
        subscriptionSeats: seats || undefined,
        currentPeriodEnd: (subscription as any).current_period_end
          ? new Date((subscription as any).current_period_end * 1000)
          : undefined,
        cancelAtPeriodEnd: (subscription as any).cancel_at_period_end,
      });
      this.logger.log(`Provider ${providerId} subscription updated: ${subscription.status}`);
      return;
    }

    if (type === 'seat_subscription') {
      const orgId = subscription.metadata?.orgId;
      if (!orgId) return;
      const seats = parseInt(subscription.metadata?.seats || '0', 10);
      // Seat quantity changes (upgrade/downgrade via portal) come through as
      // subscription item quantity — prefer it over checkout-time metadata.
      const quantity = subscription.items?.data?.[0]?.quantity;
      await this.orgsRepository.update(orgId, {
        subscriptionStatus: subscription.status,
        planCode: subscription.metadata?.planCode,
        seatsPurchased: quantity && quantity > 0 ? quantity : seats || undefined,
      });
      this.logger.log(`Org ${orgId} seat subscription updated: ${subscription.status}`);
      return;
    }

    if (type === 'coaching_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.usersRepository.update(userId, {
        stripeSubscriptionId: subscription.id,
        coachingSubscriptionStatus: subscription.status,
        coachingCurrentPeriodEnd: (subscription as any).current_period_end
          ? new Date((subscription as any).current_period_end * 1000)
          : undefined,
        coachingCancelAtPeriodEnd: (subscription as any).cancel_at_period_end,
      });
      await this.upsertCoachingSubscription(userId, subscription.id, subscription.status);
      this.logger.log(`User ${userId} coaching subscription updated: ${subscription.status}`);
      return;
    }

    if (type === 'dispute_pro_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.upsertDisputeProSubscription(userId, subscription.id, subscription.status);
      this.logger.log(`User ${userId} Dispute Pro subscription updated: ${subscription.status}`);
      return;
    }

    if (type === 'sms_alerts_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.upsertSmsAlertSubscription(
        userId,
        subscription.id,
        subscription.status,
        subscription.metadata?.phone,
      );
      this.logger.log(`User ${userId} SMS alerts subscription updated: ${subscription.status}`);
      return;
    }

    if (type === 'partner_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.upsertPartnerSubscription(userId, subscription.id, subscription.status);
      this.logger.log(`User ${userId} partner subscription updated: ${subscription.status}`);
      return;
    }

    this.logger.log(`subscription.updated with no recognized type metadata: ${subscription.id}`);
  }

  private async handleSubscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
    const type = subscription.metadata?.type;

    if (type === 'dispute_pro_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.upsertDisputeProSubscription(userId, subscription.id, 'canceled', undefined, new Date());
      this.logger.log(`User ${userId} Dispute Pro subscription canceled`);
      return;
    }

    if (type === 'partner_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.upsertPartnerSubscription(userId, subscription.id, 'canceled', undefined, new Date());
      this.logger.log(`User ${userId} partner subscription canceled`);
      return;
    }

    if (type === 'directory_listing') {
      const providerId = subscription.metadata?.providerId;
      if (!providerId) return;
      const active = ['active', 'trialing'].includes(subscription.status);
      await this.providersService.updateBillingFields(providerId, {
        featuredUntil: (subscription as any).current_period_end
          ? new Date((subscription as any).current_period_end * 1000)
          : undefined,
        ...(active ? {} : { featuredTier: null }),
      });
      // Lapsed exclusive → first waitlisted firm gets a shot at the city.
      if (!active) {
        try {
          const provider = await this.providersService.getProviderById(providerId);
          for (const region of provider.featuredRegions || []) {
            await this.providersService.notifyExclusiveWaitlist(region);
          }
        } catch (e) {
          this.logger.warn(`waitlist notification failed for ${providerId}: ${e}`);
        }
      }
    }

    if (type === 'provider_subscription') {
      const providerId = subscription.metadata?.providerId;
      if (!providerId) return;
      await this.providersService.updateBillingFields(providerId, {
        subscriptionStatus: 'canceled',
        subscriptionTier: null,
        subscriptionSeats: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        subscriptionType: 'pay_per_lead',
        isAcceptingLeads: false,
      });
      this.logger.log(`Provider ${providerId} subscription canceled`);

      // Send cancellation email
      try {
        const provider = await this.providersRepository.findOne({ where: { id: providerId } });
        if (provider) {
          await this.emailService.sendSubscriptionCancelled(provider, 'provider_subscription');
        }
      } catch (err) {
        this.logger.error(`Failed to send subscription cancelled email: ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }

    if (type === 'seat_subscription') {
      const orgId = subscription.metadata?.orgId;
      if (!orgId) return;
      await this.orgsRepository.update(orgId, {
        subscriptionStatus: 'canceled',
      });
      this.logger.log(`Org ${orgId} seat subscription canceled`);
      return;
    }

    if (type === 'coaching_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.usersRepository.update(userId, {
        coachingSubscriptionStatus: 'canceled',
        coachingCurrentPeriodEnd: undefined,
        coachingCancelAtPeriodEnd: false,
      });
      await this.upsertCoachingSubscription(userId, subscription.id, 'canceled', undefined, new Date());
      this.logger.log(`User ${userId} coaching subscription canceled`);

      // Send cancellation email (respect notification preferences)
      try {
        const user = await this.usersRepository.findOne({ where: { id: userId } });
        if (user && user.emailNotifications !== false) {
          await this.emailService.sendSubscriptionCancelled(user, 'coaching');
        }
      } catch (err) {
        this.logger.error(`Failed to send subscription cancelled email: ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }

    if (type === 'sms_alerts_subscription') {
      const userId = subscription.metadata?.userId;
      if (!userId) return;
      await this.upsertSmsAlertSubscription(
        userId,
        subscription.id,
        'canceled',
        subscription.metadata?.phone,
        undefined,
        new Date(),
      );
      this.logger.log(`User ${userId} SMS alerts subscription canceled`);
      return;
    }

    this.logger.log(`subscription.deleted with no recognized type metadata: ${subscription.id}`);
  }

  private async handleInvoicePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
    // API 2026-06-24.dahlia moves the sub ref to
    // invoice.parent.subscription_details.subscription — the legacy
    // top-level invoice.subscription is absent, so every payment-failure
    // was skipping with "no subscription id" and dunning emails never sent.
    const parentSub = (invoice as any).parent?.subscription_details?.subscription;
    const legacySub = (invoice as any).subscription;
    const subscriptionId =
      (typeof parentSub === 'string' ? parentSub : parentSub?.id) ??
      (typeof legacySub === 'string' ? legacySub : legacySub?.id) ??
      undefined;
    const customerId = typeof invoice.customer === 'string' ? invoice.customer : undefined;
    if (!subscriptionId) {
      this.logger.warn(`invoice.payment_failed with no subscription id: ${invoice.id}`);
      return;
    }

    let type: string | undefined;
    let userId: string | undefined;
    let providerId: string | undefined;

    try {
      const subscription = await this.stripe.subscriptions.retrieve(subscriptionId) as Stripe.Subscription;
      type = subscription.metadata?.type;
      userId = subscription.metadata?.userId;
      providerId = subscription.metadata?.providerId;
    } catch (err) {
      this.logger.error(`Failed to retrieve subscription ${subscriptionId} for payment failure: ${err instanceof Error ? err.message : String(err)}`);
    }

    const amount = (invoice as any).amount_due ? (invoice as any).amount_due / 100 : undefined;

    if (type === 'coaching_subscription' && userId) {
      try {
        const user = await this.usersRepository.findOne({ where: { id: userId } });
        if (user && user.emailNotifications !== false) {
          await this.emailService.sendPaymentFailed(user, 'coaching', amount);
        }
      } catch (err) {
        this.logger.error(`Failed to send payment failed email: ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }

    if (type === 'provider_subscription' && providerId) {
      try {
        const provider = await this.providersRepository.findOne({ where: { id: providerId } });
        if (provider) {
          await this.emailService.sendPaymentFailed(provider, 'provider_subscription', amount);
        }
      } catch (err) {
        this.logger.error(`Failed to send payment failed email: ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }

    // Fallback: try to resolve by Stripe customer id when metadata is missing
    if (customerId && !userId && !providerId) {
      try {
        const user = await this.usersRepository.findOne({ where: { stripeCustomerId: customerId } });
        if (user && user.emailNotifications !== false) {
          await this.emailService.sendPaymentFailed(user, 'coaching', amount);
          return;
        }
        const provider = await this.providersRepository.findOne({ where: { stripeCustomerId: customerId } });
        if (provider) {
          await this.emailService.sendPaymentFailed(provider, 'provider_subscription', amount);
        }
      } catch (err) {
        this.logger.error(`Failed to send payment failed email (fallback): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    this.logger.warn(`invoice.payment_failed with no recognized type metadata: ${invoice.id}`);
  }

  /**
   * SMS-alert billing ledger update. This never re-enables alerts after a STOP
   * or manual disable: entitlement requires both an active Stripe status and
   * the product-side alertsEnabled flag in sms_alert_subscriptions.
   */
  private async upsertSmsAlertSubscription(
    userId: string,
    stripeSubscriptionId: string,
    status: string,
    phone?: string,
    startedAt?: Date,
    canceledAt?: Date,
  ): Promise<void> {
    let row = await this.smsAlertSubscriptionsRepository.findOne({
      where: { stripeSubscriptionId },
    });
    if (!row) {
      row = await this.smsAlertSubscriptionsRepository.findOne({ where: { userId } });
    }
    row = row || this.smsAlertSubscriptionsRepository.create({ userId, phone: phone || '' });
    row.userId = userId;
    row.stripeSubscriptionId = stripeSubscriptionId;
    row.status = status;
    if (phone) row.phone = phone;
    if (startedAt && !row.startedAt) row.startedAt = startedAt;
    // Active Stripe status may arrive either at checkout completion or later
    // as incomplete→active. Product opt-out always wins; re-consent requires a
    // new checkout, which clears optedOutAt before the webhook completes.
    if (!row.optedOutAt && row.consentAt && ['active', 'trialing'].includes(status)) {
      row.alertsEnabled = true;
    }
    if (canceledAt) {
      row.canceledAt = canceledAt;
      row.alertsEnabled = false;
    }
    await this.smsAlertSubscriptionsRepository.save(row);
  }

  private async upsertDisputeProSubscription(
    userId: string,
    stripeSubscriptionId: string,
    status: string,
    subscribedAt?: Date,
    canceledAt?: Date,
  ): Promise<void> {
    let row = await this.disputeProSubscriptionsRepository.findOne({
      where: { stripeSubscriptionId },
    });
    if (!row) {
      row = await this.disputeProSubscriptionsRepository.findOne({ where: { userId } });
    }
    row = row || this.disputeProSubscriptionsRepository.create({ userId });
    row.userId = userId;
    row.stripeSubscriptionId = stripeSubscriptionId;
    row.status = status;
    if (subscribedAt && !row.subscribedAt) row.subscribedAt = subscribedAt;
    if (canceledAt) row.canceledAt = canceledAt;
    await this.disputeProSubscriptionsRepository.save(row);
  }

  private async upsertPartnerSubscription(
    userId: string,
    stripeSubscriptionId: string,
    status: string,
    subscribedAt?: Date,
    canceledAt?: Date,
  ): Promise<void> {
    let row = await this.partnerSubscriptionsRepository.findOne({
      where: { stripeSubscriptionId },
    });
    if (!row) {
      row = await this.partnerSubscriptionsRepository.findOne({ where: { userId } });
    }
    row = row || this.partnerSubscriptionsRepository.create({ userId });
    row.userId = userId;
    row.stripeSubscriptionId = stripeSubscriptionId;
    row.status = status;
    if (subscribedAt && !row.subscribedAt) row.subscribedAt = subscribedAt;
    if (canceledAt) row.canceledAt = canceledAt;
    await this.partnerSubscriptionsRepository.save(row);
  }

  private async upsertCoachingSubscription(
    userId: string,
    stripeSubscriptionId: string,
    status: string,
    startedAt?: Date,
    canceledAt?: Date,
  ): Promise<void> {
    const existing = await this.coachingSubscriptionsRepository.findOne({
      where: { stripeSubscriptionId },
    });
    const subscription = existing || this.coachingSubscriptionsRepository.create({ userId, stripeSubscriptionId });
    subscription.userId = userId;
    subscription.stripeSubscriptionId = stripeSubscriptionId;
    subscription.status = status;
    if (startedAt && !subscription.startedAt) subscription.startedAt = startedAt;
    if (canceledAt) subscription.canceledAt = canceledAt;
    await this.coachingSubscriptionsRepository.save(subscription);
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /**
   * Marks a lead as sold to the provider after a successful pay-per-lead
   * checkout. Mirrors the pricing logic in LeadsService so the recorded
   * salePrice matches what was charged.
   */
  private async fulfillLeadPurchase(leadId: string, providerId: string, salePrice: number): Promise<void> {
    const lead = await this.leadsRepository.findOne({ where: { id: leadId } });
    if (!lead) {
      this.logger.warn(`fulfillLeadPurchase: lead ${leadId} not found`);
      return;
    }
    if (lead.status === 'sold' && lead.purchasedBy === providerId) {
      this.logger.log(`Lead ${leadId} already purchased by provider ${providerId}, skipping`);
      return;
    }
    if (lead.status !== 'available') {
      this.logger.warn(`fulfillLeadPurchase: lead ${leadId} no longer available (status=${lead.status})`);
      return;
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30); // 30-day exclusive access window

    await this.leadsRepository.update(leadId, {
      status: 'sold',
      purchasedBy: providerId,
      salePrice,
      purchasedAt: new Date(),
      expiresAt,
    });
    this.logger.log(`Lead ${leadId} sold to provider ${providerId} for $${salePrice}`);

    // Send lead purchase confirmation email to the provider
    try {
      const provider = await this.providersRepository.findOne({ where: { id: providerId } });
      if (provider) {
        await this.emailService.sendLeadPurchaseConfirmation(provider, lead, salePrice);
      }
    } catch (err) {
      this.logger.error(`Failed to send lead purchase confirmation: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private calculateLeadPrice(lead: Lead): number {
    const debt = Number(lead.totalDebt) || 0;
    if (debt >= 50000) return 300;
    if (debt >= 25000) return 200;
    if (debt >= 15000) return 150;
    if (debt >= 10000) return 100;
    return 75;
  }
}
