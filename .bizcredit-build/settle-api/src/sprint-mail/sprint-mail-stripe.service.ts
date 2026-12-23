import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

@Injectable()
export class SprintMailStripeService {
  private readonly logger = new Logger(SprintMailStripeService.name);
  private stripeClient?: Stripe;

  constructor(private readonly configService: ConfigService) {}

  /** Mirrors the lazy env-only client pattern used by the existing Stripe service. */
  private get stripe(): Stripe {
    const key = this.configService.get<string>('STRIPE_SECRET_KEY');
    if (!key) throw new BadRequestException('STRIPE_SECRET_KEY is not configured');
    if (!this.stripeClient) {
      this.stripeClient = new Stripe(key, { apiVersion: '2026-06-24.dahlia' });
    }
    return this.stripeClient;
  }

  async createCustomer(email: string): Promise<string> {
    const customer = await this.stripe.customers.create({ email });
    return customer.id;
  }

  async createCheckoutSession(input: {
    customerId?: string;
    customerEmail: string;
    userId: string;
    orderId: string;
    roundId?: string;
    roundNumber?: number;
    letterCount: number;
    /** Frontend path the consumer returns to after checkout; defaults to the round print page. */
    returnPath?: string;
    unitPriceCents: number;
    singleLineItem?: boolean;
  }): Promise<Stripe.Checkout.Session> {
    const frontendUrl = this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3025';
    const letterWord = input.letterCount === 1 ? 'letter' : 'letters';
    return this.stripe.checkout.sessions.create({
      mode: 'payment',
      customer: input.customerId,
      customer_email: input.customerId ? undefined : input.customerEmail,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: 'Sprint Mail — print + USPS Certified Mail',
              description: `Printing, packaging, and USPS Certified Mail with tracking for ${input.letterCount} consumer-reviewed dispute ${letterWord}. This is a mailing service only; paying does not change or improve any dispute outcome.`,
            },
            unit_amount: input.unitPriceCents,
          },
          quantity: input.singleLineItem ? 1 : input.letterCount,
        },
      ],
      metadata: {
        type: 'sprint_mail',
        userId: input.userId,
        orderId: input.orderId,
        ...(input.roundId ? { roundId: input.roundId } : {}),
        letterCount: String(input.letterCount),
      },
      success_url: `${frontendUrl}${input.returnPath || `/dashboard/disputes/print/${input.roundId}`}?sprint_mail=success&order_id=${input.orderId}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendUrl}${input.returnPath || `/dashboard/disputes/print/${input.roundId}`}?sprint_mail=cancelled&order_id=${input.orderId}`,
    });
  }

  verifyWebhookSignature(payload: Buffer, signature: string): Stripe.Event {
    const webhookSecret = this.configService.get<string>('SPRINT_MAIL_STRIPE_WEBHOOK_SECRET')
      || this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      throw new BadRequestException('SPRINT_MAIL_STRIPE_WEBHOOK_SECRET is not configured');
    }
    try {
      return this.stripe.webhooks.constructEvent(payload, signature, webhookSecret);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Sprint Mail Stripe webhook signature verification failed: ${message}`);
      throw new BadRequestException('Webhook signature verification failed');
    }
  }
}
