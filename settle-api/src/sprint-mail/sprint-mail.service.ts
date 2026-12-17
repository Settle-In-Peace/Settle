import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHmac, timingSafeEqual } from 'crypto';
import Stripe from 'stripe';
import { User } from '../entities/user.entity';
import { BUREAU_ADDRESSES } from '../disputes/dispute-letters.service';
import { DisputesService } from '../disputes/disputes.service';
import { DisputeLetter } from '../disputes/entities/dispute-letter.entity';
import { DisputeRoundStatus } from '../disputes/entities/dispute-round.entity';
import { EmailService } from '../email/email.service';
import { LobAddress, LobService } from './lob.service';
import { SprintMailStripeService } from './sprint-mail-stripe.service';
import { SprintMailLetter, SprintMailLetterStatus } from './entities/sprint-mail-letter.entity';
import { SprintMailOrder, SprintMailOrderStatus } from './entities/sprint-mail-order.entity';

export interface SprintMailAddressInput {
  name?: string;
  fullName?: string;
  company?: string;
  addressLine1?: string;
  addressLine2?: string;
  address_line1?: string;
  address_line2?: string;
  cityStateZip?: string;
  city?: string;
  state?: string;
  zip?: string;
}

export interface SprintMailCheckoutBody {
  roundId?: string;
  sender?: SprintMailAddressInput;
  recipientOverrides?: Record<string, SprintMailAddressInput>;
}

export interface StandaloneLetterInput {
  /** Full letter text the consumer reviewed; stored as the mailing snapshot. */
  body: string;
  recipient: SprintMailAddressInput;
  recipientLabel?: string;
  /** Optional tagging for tracking/UX (e.g. bureau key, furnisher name). */
  referenceLabel?: string;
}

export interface SprintMailStandaloneBody {
  letters?: StandaloneLetterInput[];
  sender?: SprintMailAddressInput;
  /** Where the consumer returns after Stripe checkout. */
  returnPath?: string;
}

interface PreparedLetter {
  letter: DisputeLetter;
  mailable: boolean;
  recipientReady: boolean;
  reason?: string;
  recipientLabel?: string;
  recipient?: LobAddress;
}

interface PreparedPacket {
  round: { id: string; roundNumber: number };
  sender?: LobAddress;
  senderIssue?: string;
  letters: PreparedLetter[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Generated self-print letters carry a consumer-only footer that must not be mailed. */
export function stripConsumerInstructions(body: string): string {
  return body.replace(/\n—\nSENDING INSTRUCTIONS FOR THE CONSUMER[\s\S]*$/m, '').trim();
}

function parseCityStateZip(value?: string): { city: string; state: string; zip: string } | null {
  const match = (value || '').trim().match(/^(.+?),\s*([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)$/);
  if (!match) return null;
  return { city: match[1].trim(), state: match[2].toUpperCase(), zip: match[3] };
}

function trackingUrlFor(trackingNumber?: string): string | undefined {
  return trackingNumber
    ? `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(trackingNumber)}`
    : undefined;
}

function dateFromUnknown(value: unknown): Date | undefined {
  if (!value) return undefined;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

@Injectable()
export class SprintMailService {
  private readonly logger = new Logger(SprintMailService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly disputes: DisputesService,
    private readonly lob: LobService,
    private readonly stripe: SprintMailStripeService,
    private readonly email: EmailService,
    @InjectRepository(SprintMailOrder) private readonly ordersRepo: Repository<SprintMailOrder>,
    @InjectRepository(SprintMailLetter) private readonly lettersRepo: Repository<SprintMailLetter>,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
  ) {}

  /**
   * Tiered per-packet pricing: the first letter carries the full margin,
   * additional letters in the same packet price near cost-plus — bureaus in a
   * round share the print run anyway, and the tier nudges consumers to mail
   * the whole packet at once, which is also the better dispute practice.
   * Lob certified cost is ~$7-8/piece all-in, so a flat sub-$10 price cannot
   * carry a real margin.
   */
  get firstLetterCents(): number {
    const configured = Number(this.configService.get<string>('SPRINT_MAIL_PRICE_FIRST_CENTS'));
    return Number.isInteger(configured) && configured > 0 ? configured : 1299;
  }

  get additionalLetterCents(): number {
    const configured = Number(this.configService.get<string>('SPRINT_MAIL_PRICE_ADDITIONAL_CENTS'));
    return Number.isInteger(configured) && configured > 0 ? configured : 899;
  }

  totalPriceCents(letterCount: number): number {
    if (!letterCount || letterCount < 1) return 0;
    return this.firstLetterCents + (letterCount - 1) * this.additionalLetterCents;
  }

  /** Lob does not expose a reliable per-letter cost at creation time; this is a configured accounting estimate. */
  get estimatedCostCents(): number {
    const configured = Number(this.configService.get<string>('SPRINT_MAIL_COST_CENTS'));
    return Number.isInteger(configured) && configured >= 0 ? configured : 800;
  }

  async quote(userId: string, roundId: string) {
    this.lob.assertConfigured();
    if (!roundId) throw new BadRequestException('roundId is required');
    const prepared = await this.preparePacket(userId, roundId);
    const mailable = prepared.letters.filter((letter) => letter.mailable);
    return {
      roundId,
      roundNumber: prepared.round.roundNumber,
      environment: this.lob.environment,
      acceptingOrders: this.lob.environment === 'live' || this.allowTestFulfill,
      priceCents: this.additionalLetterCents,
      firstLetterCents: this.firstLetterCents,
      additionalLetterCents: this.additionalLetterCents,
      letterCount: mailable.length,
      totalLetters: prepared.letters.length,
      totalCents: this.totalPriceCents(mailable.length),
      senderComplete: Boolean(prepared.sender),
      senderIssue: prepared.senderIssue,
      letters: prepared.letters.map((entry) => ({
        letterId: entry.letter.id,
        letterType: entry.letter.letterType,
        bureau: entry.letter.bureau,
        recipientLabel: entry.recipientLabel,
        mailable: entry.mailable,
        needsRecipientAddress: !entry.recipientReady,
        reason: entry.reason,
      })),
      disclosure: 'Sprint Mail is a printing and mailing service only. You review every letter first. Paying for printing and USPS Certified Mail does not change, improve, or guarantee any dispute outcome. Free self-printing remains available.',
    };
  }

  async checkout(userId: string, body: SprintMailCheckoutBody) {
    this.lob.assertConfigured();
    // Money safety gate: never charge a consumer real money while fulfillment
    // is impossible. Stripe is live in production, so without this gate a
    // paying customer would be charged for letters that can never print or
    // mail — an up-front fee for a service that cannot be rendered. The free
    // self-print path stays fully available either way.
    if (this.lob.environment !== 'live' && !this.allowTestFulfill) {
      throw new ServiceUnavailableException(
        'Sprint Mail print-and-mail is not taking orders yet — the mailing provider is not activated, and we do not charge for a service we cannot deliver. Printing your letters yourself remains free: use the print button on this page and mail them USPS Certified from any post office.',
      );
    }
    if (!body?.roundId) throw new BadRequestException('roundId is required');
    const prepared = await this.preparePacket(userId, body.roundId, body.sender, body.recipientOverrides || {});
    if (!prepared.sender) {
      throw new BadRequestException(prepared.senderIssue || 'A valid sender mailing address is required. Use street, city, state, and ZIP.');
    }
    const mailable = prepared.letters.filter((entry) => entry.mailable && entry.recipient);
    if (!mailable.length) {
      throw new BadRequestException('No letters in this packet have a deliverable recipient address. Bureau letters are addressed automatically; furnisher letters need recipientOverrides.');
    }

    const existing = await this.ordersRepo.findOne({
      where: { userId, roundId: body.roundId },
      order: { createdAt: 'DESC' },
    });
    if (existing && existing.status !== SprintMailOrderStatus.DRAFT) {
      throw new ConflictException('This round already has a Sprint Mail order. Check the order tracking status instead of paying again.');
    }
    await this.lettersRepo.createQueryBuilder()
      .delete()
      .where('user_id = :userId', { userId })
      .andWhere('round_id = :roundId', { roundId: body.roundId })
      .andWhere('status = :status', { status: SprintMailLetterStatus.DRAFT })
      .execute();
    await this.ordersRepo.createQueryBuilder()
      .delete()
      .where('user_id = :userId', { userId })
      .andWhere('round_id = :roundId', { roundId: body.roundId })
      .andWhere('status = :status', { status: SprintMailOrderStatus.DRAFT })
      .execute();

    const packetRound = await this.disputes.getRound(userId, body.roundId);
    const order = await this.ordersRepo.save(this.ordersRepo.create({
      userId,
      roundId: body.roundId,
      status: SprintMailOrderStatus.DRAFT,
      letterCount: mailable.length,
      priceCents: this.totalPriceCents(mailable.length),
      costCents: mailable.length * this.estimatedCostCents,
      currency: 'usd',
    }));

    for (const entry of mailable) {
      await this.lettersRepo.save(this.lettersRepo.create({
        orderId: order.id,
        userId,
        roundId: body.roundId,
        disputeLetterId: entry.letter.id,
        itemId: entry.letter.itemId,
        status: SprintMailLetterStatus.DRAFT,
        recipientLabel: entry.recipientLabel || 'Recipient',
        recipientAddress: entry.recipient as unknown as Record<string, string>,
        senderAddress: prepared.sender as unknown as Record<string, string>,
        costCents: this.estimatedCostCents,
        priceCents: mailable.indexOf(entry) === 0 ? this.firstLetterCents : this.additionalLetterCents,
        trackingEvents: [],
      }));
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('user not found');
    let customerId = user.stripeCustomerId;
    if (!customerId) {
      customerId = await this.stripe.createCustomer(user.email);
      await this.usersRepo.update(user.id, { stripeCustomerId: customerId });
    }

    const session = await this.stripe.createCheckoutSession({
      customerId,
      customerEmail: user.email,
      userId,
      orderId: order.id,
      roundId: body.roundId,
      roundNumber: packetRound.roundNumber,
      letterCount: mailable.length,
      unitPriceCents: this.totalPriceCents(mailable.length),
      singleLineItem: true,
    });
    order.stripeCheckoutSessionId = session.id;
    await this.ordersRepo.save(order);

    return {
      url: session.url,
      sessionId: session.id,
      orderId: order.id,
      letterCount: mailable.length,
      skippedLetters: prepared.letters.filter((entry) => !entry.mailable).map((entry) => ({
        letterId: entry.letter.id,
        recipientLabel: entry.recipientLabel,
        reason: entry.reason,
      })),
      totalCents: order.priceCents,
    };
  }

  /**
   * Standalone letters — specialty-bureau disputes, disclosure requests,
   * furnisher-directed mail. Same money-safety gate, pricing, review-first
   * disclosure and Lob pipeline as round packets; the only difference is the
   * content arrives with the request instead of being generated in a round.
   */
  private prepareStandalone(body: SprintMailStandaloneBody) {
    if (!body?.letters?.length) throw new BadRequestException('At least one letter is required');
    if (body.letters.length > 10) throw new BadRequestException('A maximum of 10 letters can be mailed in one order');
    const sender = this.normalizeAddressInput(body.sender || {}, true);
    const letters = body.letters.map((input, index) => {
      const cleanBody = stripConsumerInstructions((input.body || '').trim());
      if (cleanBody.length < 100) {
        throw new BadRequestException(`Letter ${index + 1} is too short to mail — review the generated letter content first`);
      }
      if (cleanBody.length > 20000) {
        throw new BadRequestException(`Letter ${index + 1} exceeds the maximum length for a mailed letter`);
      }
      const recipient = this.normalizeAddressInput(input.recipient || {}, false);
      return {
        body: cleanBody,
        recipient,
        recipientLabel: (input.recipientLabel || recipient.company || recipient.name || 'Recipient').slice(0, 255),
      };
    });
    return { sender, letters };
  }

  async standaloneQuote(userId: string, body: SprintMailStandaloneBody) {
    this.lob.assertConfigured();
    void userId;
    const prepared = this.prepareStandalone(body);
    return {
      environment: this.lob.environment,
      acceptingOrders: this.lob.environment === 'live' || this.allowTestFulfill,
      letterCount: prepared.letters.length,
      firstLetterCents: this.firstLetterCents,
      additionalLetterCents: this.additionalLetterCents,
      totalCents: this.totalPriceCents(prepared.letters.length),
      letters: prepared.letters.map((entry) => ({ recipientLabel: entry.recipientLabel })),
      disclosure: 'Sprint Mail is a printing and mailing service only. You review every letter first. Paying for printing and USPS Certified Mail does not change, improve, or guarantee any dispute outcome. Free self-printing remains available.',
    };
  }

  async standaloneCheckout(userId: string, body: SprintMailStandaloneBody) {
    this.lob.assertConfigured();
    if (this.lob.environment !== 'live' && !this.allowTestFulfill) {
      throw new ServiceUnavailableException(
        'Sprint Mail print-and-mail is not taking orders yet — the mailing provider is not activated, and we do not charge for a service we cannot deliver. Printing your letters yourself remains free: use the print button on this page and mail them USPS Certified from any post office.',
      );
    }
    const prepared = this.prepareStandalone(body);

    // Drop prior unpaid standalone drafts so repeated checkout attempts don't pile up.
    const staleDrafts = await this.ordersRepo.find({
      where: { userId, status: SprintMailOrderStatus.DRAFT, sourceType: 'standalone' },
    });
    for (const stale of staleDrafts) {
      await this.lettersRepo.delete({ orderId: stale.id });
      await this.ordersRepo.delete({ id: stale.id });
    }

    const order = await this.ordersRepo.save(this.ordersRepo.create({
      userId,
      roundId: undefined,
      sourceType: 'standalone',
      status: SprintMailOrderStatus.DRAFT,
      letterCount: prepared.letters.length,
      priceCents: this.totalPriceCents(prepared.letters.length),
      costCents: prepared.letters.length * this.estimatedCostCents,
      currency: 'usd',
    }));

    for (const [index, entry] of prepared.letters.entries()) {
      await this.lettersRepo.save(this.lettersRepo.create({
        orderId: order.id,
        userId,
        roundId: undefined,
        disputeLetterId: undefined,
        letterBody: entry.body,
        status: SprintMailLetterStatus.DRAFT,
        recipientLabel: entry.recipientLabel,
        recipientAddress: entry.recipient as unknown as Record<string, string>,
        senderAddress: prepared.sender as unknown as Record<string, string>,
        costCents: this.estimatedCostCents,
        priceCents: index === 0 ? this.firstLetterCents : this.additionalLetterCents,
        trackingEvents: [],
      }));
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('user not found');
    let customerId = user.stripeCustomerId;
    if (!customerId) {
      customerId = await this.stripe.createCustomer(user.email);
      await this.usersRepo.update(user.id, { stripeCustomerId: customerId });
    }

    const session = await this.stripe.createCheckoutSession({
      customerId,
      customerEmail: user.email,
      userId,
      orderId: order.id,
      letterCount: prepared.letters.length,
      unitPriceCents: this.totalPriceCents(prepared.letters.length),
      singleLineItem: true,
      returnPath: body.returnPath || '/dashboard/specialty-bureaus',
    });
    order.stripeCheckoutSessionId = session.id;
    await this.ordersRepo.save(order);

    return {
      url: session.url,
      sessionId: session.id,
      orderId: order.id,
      letterCount: prepared.letters.length,
      totalCents: order.priceCents,
    };
  }

  async listOrders(userId: string) {
    const orders = (await this.ordersRepo.find({ where: { userId }, order: { createdAt: 'DESC' } }))
      .filter((order) => order.status !== SprintMailOrderStatus.DRAFT);
    const letters = await this.lettersRepo.find({ where: { userId }, order: { createdAt: 'ASC' } });
    return orders.map((order) => ({
      ...order,
      letters: letters.filter((letter) => letter.orderId === order.id),
    }));
  }

  async retrySubmission(userId: string, orderId: string) {
    this.lob.assertConfigured();
    const order = await this.ordersRepo.findOne({ where: { id: orderId, userId } });
    if (!order) throw new NotFoundException('Sprint Mail order not found');
    if (![SprintMailOrderStatus.PAID, SprintMailOrderStatus.FAILED].includes(order.status)) {
      throw new BadRequestException('Only paid or failed orders can be retried');
    }
    return this.submitOrder(order.id);
  }

  private async preparePacket(
    userId: string,
    roundId: string,
    senderInput?: SprintMailAddressInput,
    recipientOverrides: Record<string, SprintMailAddressInput> = {},
  ): Promise<PreparedPacket> {
    const packet = await this.disputes.getRoundPacket(userId, roundId);
    if (!packet.letters.length) throw new BadRequestException('No generated letters exist for this round');

    let sender: LobAddress | undefined;
    let senderIssue: string | undefined;
    try {
      sender = senderInput
        ? this.normalizeAddressInput(senderInput, true)
        : this.parseSenderFromLetter(packet.letters[0].body);
    } catch (err) {
      senderIssue = err instanceof Error ? err.message : 'Sender address could not be read from the generated letter';
    }

    return {
      round: packet.round,
      sender,
      senderIssue,
      letters: packet.letters.map((letter) => this.evaluateLetter(letter, sender, recipientOverrides[letter.id])),
    };
  }

  private evaluateLetter(
    letter: DisputeLetter,
    sender: LobAddress | undefined,
    override?: SprintMailAddressInput,
  ): PreparedLetter {
    let recipient: LobAddress | undefined;
    let recipientLabel: string | undefined;
    let reason: string | undefined;

    try {
      if (override) {
        recipient = this.normalizeAddressInput(override, false);
        recipientLabel = recipient.company || recipient.name || 'Recipient';
      } else if (letter.bureau && BUREAU_ADDRESSES[letter.bureau.toLowerCase()]) {
        recipient = this.addressFromBureauLines(BUREAU_ADDRESSES[letter.bureau.toLowerCase()]);
        recipientLabel = recipient.company || recipient.name || letter.bureau;
      } else {
        reason = 'Furnisher-directed letters do not have a verified mailing address in the generated packet. Provide recipientOverrides or print and mail this letter yourself.';
        recipientLabel = 'Furnisher address needed';
      }
    } catch (err) {
      reason = err instanceof Error ? err.message : 'Recipient address is invalid';
      recipientLabel = 'Recipient address invalid';
    }

    if (!sender) {
      reason = reason || 'Sender address could not be parsed from the letter';
    }

    return {
      letter,
      recipient,
      recipientReady: Boolean(recipient),
      recipientLabel,
      reason,
      mailable: Boolean(sender && recipient),
    };
  }

  private normalizeAddressInput(input: SprintMailAddressInput, sender: boolean): LobAddress {
    const line1 = (input.addressLine1 || input.address_line1 || '').trim();
    const line2 = (input.addressLine2 || input.address_line2 || '').trim() || undefined;
    const parsedCity = input.cityStateZip ? parseCityStateZip(input.cityStateZip) : null;
    const city = (input.city || parsedCity?.city || '').trim();
    const state = (input.state || parsedCity?.state || '').trim().toUpperCase();
    const zip = (input.zip || parsedCity?.zip || '').trim();
    const name = (input.name || input.fullName || '').trim() || undefined;
    const company = (input.company || '').trim() || undefined;
    if (!line1 || !city || !/^[A-Z]{2}$/.test(state) || !/^\d{5}(-\d{4})?$/.test(zip)) {
      throw new BadRequestException(`${sender ? 'Sender' : 'Recipient'} address must include street, city, two-letter state, and ZIP`);
    }
    if (!name && !company) {
      throw new BadRequestException(`${sender ? 'Sender' : 'Recipient'} name or company is required`);
    }
    return {
      name,
      company,
      address_line1: line1,
      address_line2: line2,
      address_city: city,
      address_state: state,
      address_zip: zip,
      address_country: 'US',
    };
  }

  private parseSenderFromLetter(body: string): LobAddress {
    const clean = stripConsumerInstructions(body);
    const firstBlock = clean.split(/\n\s*\n/)[0] || '';
    const lines = firstBlock.split('\n').map((line) => line.trim()).filter(Boolean);
    const cityIndex = lines.findIndex((line) => parseCityStateZip(line));
    if (cityIndex < 2) {
      throw new BadRequestException('Sender address could not be parsed from the generated letter; provide sender explicitly');
    }
    const cityStateZip = parseCityStateZip(lines[cityIndex]);
    const addressLines = lines.slice(1, cityIndex);
    if (!cityStateZip || !addressLines.length) {
      throw new BadRequestException('Sender address could not be parsed from the generated letter; provide sender explicitly');
    }
    return this.normalizeAddressInput({
      name: lines[0],
      addressLine1: addressLines[0],
      addressLine2: addressLines.slice(1).join(' ') || undefined,
      city: cityStateZip.city,
      state: cityStateZip.state,
      zip: cityStateZip.zip,
    }, true);
  }

  private addressFromBureauLines(lines: string[]): LobAddress {
    const cityStateZip = parseCityStateZip(lines[lines.length - 1]);
    if (!cityStateZip || lines.length < 3) throw new BadRequestException('Bureau address is invalid');
    return {
      company: lines.slice(0, -2).join(' '),
      address_line1: lines[lines.length - 2],
      address_city: cityStateZip.city,
      address_state: cityStateZip.state,
      address_zip: cityStateZip.zip,
      address_country: 'US',
    };
  }

  renderLetterHtml(body: string): string {
    const clean = stripConsumerInstructions(body);
    const htmlBody = escapeHtml(clean);
    return `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:8.5in 11in;margin:.72in}body{margin:0;color:#111;font-family:Georgia,'Times New Roman',serif;font-size:11pt;line-height:1.55}.letter{white-space:pre-wrap}.date-block{margin-top:18pt}</style></head><body><div class="letter">${htmlBody}</div></body></html>`;
  }

  async handleStripeCheckout(session: Stripe.Checkout.Session) {
    if (session.metadata?.type !== 'sprint_mail') return { handled: false };
    if (session.mode === 'payment' && session.payment_status !== 'paid') {
      return { handled: true, fulfilled: false, reason: 'payment is not yet paid' };
    }
    const orderId = session.metadata?.orderId;
    if (!orderId) throw new BadRequestException('Sprint Mail checkout session is missing orderId metadata');
    const order = await this.ordersRepo.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Sprint Mail order not found for Stripe session');

    const paymentIntent = typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
    order.stripePaymentIntentId = paymentIntent || order.stripePaymentIntentId;
    order.paidAt = order.paidAt || new Date();
    order.status = SprintMailOrderStatus.PAID;
    order.failureReason = undefined;
    await this.ordersRepo.save(order);
    await this.lettersRepo.update(
      { orderId: order.id, status: SprintMailLetterStatus.DRAFT },
      { status: SprintMailLetterStatus.PAID },
    );

    const result = await this.submitOrder(order.id);
    await this.alertOwnerPaidOrder(order, result);
    return { handled: true, fulfilled: true, ...result };
  }

  /**
   * Demand-gated fulfillment: while Lob is in test mode, paid orders are
   * queued (order stays PAID, letters stay PAID) instead of creating
   * test letters that never mail. Retry submission once LOB_ENV=live.
   * Set SPRINT_MAIL_TEST_FULFILL=true to allow test-mode letters.
   */
  private get allowTestFulfill(): boolean {
    return (this.configService.get<string>('SPRINT_MAIL_TEST_FULFILL') || '').trim().toLowerCase() === 'true';
  }

  private async alertOwnerPaidOrder(order: SprintMailOrder, result: { submitted: number; failed: number; queued?: boolean }) {
    const to = (this.configService.get<string>('OWNER_ALERT_EMAIL') || '').trim();
    if (!to) return;
    const amount = `$${(order.priceCents / 100).toFixed(2)}`;
    const customer = await this.usersRepo.findOne({ where: { id: order.userId } });
    const row = (label: string, value: string) =>
      `<tr><td style="padding: 8px 0; color: #71717a; font-size: 13px; vertical-align: top; width: 110px;">${label}</td><td style="padding: 8px 0; color: #18181b; font-size: 13px; font-weight: 600;">${value}</td></tr>`;
    const statusHtml = result.queued
      ? `<div style="background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 12px 14px; margin: 16px 0; font-size: 13px; color: #92400e;"><strong>Action needed — letters queued.</strong> Lob is still in test mode. Add a payment method at dashboard.lob.com/billing/payments, confirm LOB_ENV=live, then retry submission.</div>`
      : `<div style="background: #ecfdf5; border: 1px solid #10b981; border-radius: 8px; padding: 12px 14px; margin: 16px 0; font-size: 13px; color: #065f46;"><strong>${result.submitted} letter${result.submitted === 1 ? '' : 's'} submitted to Lob</strong>${result.failed ? ` — ${result.failed} failed` : ''}. Certified mail, tracking active.</div>`;
    const html = `
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #18181b;">
  <div style="border-bottom: 3px solid #2563eb; padding-bottom: 12px; margin-bottom: 20px;">
    <span style="font-size: 15px; font-weight: 800; letter-spacing: -0.02em;">Settle In Peace</span>
    <span style="float: right; font-size: 11px; font-weight: 700; color: #2563eb; text-transform: uppercase; letter-spacing: 0.08em; padding-top: 3px;">Sprint Mail</span>
  </div>
  <p style="font-size: 13px; color: #71717a; margin: 0 0 4px;">New paid order</p>
  <p style="font-size: 34px; font-weight: 800; letter-spacing: -0.03em; margin: 0 0 16px;">${amount}</p>
  ${statusHtml}
  <table style="width: 100%; border-collapse: collapse; margin-top: 8px;">
    ${row('Customer', customer?.email || order.userId)}
    ${row('Letters', `${order.letterCount}`)}
    ${row('Order', `<span style="font-family: ui-monospace, monospace; font-size: 12px;">${order.id}</span>`)}
    ${order.roundId ? row('Round', `<span style="font-family: ui-monospace, monospace; font-size: 12px;">${order.roundId}</span>`) : row('Type', 'Standalone letters')}
    ${row('Paid at', order.paidAt ? order.paidAt.toUTCString() : '—')}
  </table>
  <p style="font-size: 11px; color: #a1a1aa; margin-top: 28px; border-top: 1px solid #e4e4e7; padding-top: 14px;">Sprint Mail owner alert · Settle In Peace operations</p>
</body>`;
    try {
      await this.email.sendEmail(
        to,
        `Sprint Mail order paid — ${amount}`,
        html,
      );
    } catch (err) {
      this.logger.warn(`owner alert email failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  private async submitOrder(orderId: string) {
    this.lob.assertConfigured();
    if (this.lob.environment !== 'live' && !this.allowTestFulfill) {
      this.logger.warn(`Sprint Mail order ${orderId} paid but Lob is in ${this.lob.environment} mode — queued until live`);
      return { orderId, submitted: 0, failed: 0, queued: true };
    }
    const order = await this.ordersRepo.findOne({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Sprint Mail order not found');
    const letters = await this.lettersRepo.find({ where: { orderId }, order: { createdAt: 'ASC' } });
    const needsRoundPacket = letters.some((letter) => letter.disputeLetterId);
    const disputeLetters = needsRoundPacket && order.roundId
      ? await this.disputes.getRoundPacket(order.userId, order.roundId)
      : { letters: [] as DisputeLetter[] };
    const byId = new Map<string, DisputeLetter>();
    for (const letter of disputeLetters.letters as DisputeLetter[]) byId.set(letter.id, letter);

    let submitted = 0;
    let failed = 0;
    for (const row of letters) {
      if (row.lobLetterId) {
        submitted += 1;
        continue;
      }
      const source = row.disputeLetterId ? byId.get(row.disputeLetterId) : undefined;
      const content = source?.body || row.letterBody;
      if (!content) {
        row.status = SprintMailLetterStatus.FAILED;
        row.failureReason = 'Source letter content no longer exists';
        await this.lettersRepo.save(row);
        failed += 1;
        continue;
      }
      try {
        const lobLetter = await this.lob.createLetter({
          description: `Sprint Mail letter ${row.id}`,
          to: row.recipientAddress as unknown as LobAddress,
          from: row.senderAddress as unknown as LobAddress,
          file: this.renderLetterHtml(content),
          idempotencyKey: `sprint-mail-${row.id}`,
        });
        row.lobLetterId = lobLetter.id;
        row.trackingNumber = lobLetter.tracking_number || row.trackingNumber;
        row.trackingUrl = trackingUrlFor(row.trackingNumber);
        row.status = SprintMailLetterStatus.SUBMITTED;
        row.submittedAt = new Date();
        row.failureReason = undefined;
        submitted += 1;
      } catch (err) {
        row.status = SprintMailLetterStatus.FAILED;
        row.failureReason = err instanceof Error ? err.message : 'Lob letter creation failed';
        failed += 1;
        this.logger.warn(`Sprint Mail letter ${row.id} failed Lob submission: ${row.failureReason}`);
      }
      await this.lettersRepo.save(row);
    }

    if (submitted > 0) {
      order.submittedAt = order.submittedAt || new Date();
    }
    order.failureReason = failed ? `${failed} letter${failed === 1 ? '' : 's'} could not be submitted to Lob` : undefined;
    await this.ordersRepo.save(order);
    await this.refreshOrderStatus(order.id);
    return { orderId: order.id, submitted, failed };
  }

  verifyLobSignature(rawBody: Buffer, signature?: string, timestamp?: string): void {
    const configuredSecret = this.configService.get<string>('LOB_WEBHOOK_SECRET');
    const secret = configuredSecret || (process.env.NODE_ENV === 'production' ? undefined : 'secret');
    if (!secret) {
      throw new ServiceUnavailableException('LOB_WEBHOOK_SECRET is not configured');
    }
    if (!signature || !timestamp) throw new UnauthorizedException('Missing Lob signature headers');

    const numeric = Number(timestamp);
    let timestampMs = Number.isFinite(numeric) ? (numeric < 1_000_000_000_000 ? numeric * 1000 : numeric) : Date.parse(timestamp);
    if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > 5 * 60 * 1000) {
      throw new UnauthorizedException('Lob webhook timestamp is outside the verification tolerance');
    }

    const expected = createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody.toString('utf8')}`)
      .digest('hex');
    const actualBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expected, 'utf8');
    if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
      throw new UnauthorizedException('Lob webhook signature verification failed');
    }
  }

  async handleLobEvent(payload: any) {
    const eventType = typeof payload?.event_type === 'string' ? payload.event_type : payload?.event_type?.id;
    const referenceId = payload?.reference_id || payload?.body?.id;
    if (!eventType || !referenceId) return { received: true, matched: false, reason: 'missing event type or reference id' };

    const row = await this.lettersRepo.findOne({ where: { lobLetterId: referenceId } });
    if (!row) return { received: true, matched: false };

    const trackingEvents = Array.isArray(payload?.body?.tracking_events) ? payload.body.tracking_events : [];
    const latestTracking = trackingEvents.length ? trackingEvents[trackingEvents.length - 1] : undefined;
    const eventTime = dateFromUnknown(latestTracking?.time) || dateFromUnknown(payload?.date_created) || new Date();
    const eventId = payload?.id || `${eventType}-${eventTime.toISOString()}`;
    const alreadyRecorded = (row.trackingEvents || []).some((event) => event.id === eventId);
    if (!alreadyRecorded) {
      row.trackingEvents = [
        ...(row.trackingEvents || []),
        {
          id: eventId,
          type: eventType,
          time: eventTime.toISOString(),
          trackingEvent: latestTracking?.name || latestTracking?.event || undefined,
          location: latestTracking?.location || undefined,
        },
      ].slice(-100);
    }

    if (payload?.body?.tracking_number && typeof payload.body.tracking_number === 'string') {
      row.trackingNumber = payload.body.tracking_number;
      row.trackingUrl = trackingUrlFor(row.trackingNumber);
    }

    if (/delivered/.test(eventType)) {
      row.status = SprintMailLetterStatus.DELIVERED;
      row.deliveredAt = eventTime;
    } else if (/returned|rejected|failed|destroyed/.test(eventType)) {
      row.status = SprintMailLetterStatus.FAILED;
      row.failureReason = `USPS/Lob event: ${eventType}`;
    } else if (/mailed|in_transit|in_local_area|processed_for_delivery|re-routed/.test(eventType)) {
      row.status = SprintMailLetterStatus.IN_TRANSIT;
    }
    await this.lettersRepo.save(row);

    if (row.roundId && /mailed|in_transit|in_local_area|processed_for_delivery|delivered/.test(eventType)) {
      await this.markRoundSentOnce(row.userId, row.roundId, eventTime);
    }
    await this.refreshOrderStatus(row.orderId);
    return { received: true, matched: true, status: row.status };
  }

  private async markRoundSentOnce(userId: string, roundId: string, sentAt: Date): Promise<void> {
    const round = await this.disputes.getRound(userId, roundId);
    if (round.status !== DisputeRoundStatus.DRAFT) return;
    await this.disputes.markRoundSent(userId, roundId, sentAt.toISOString());
  }

  private async refreshOrderStatus(orderId: string): Promise<void> {
    const order = await this.ordersRepo.findOne({ where: { id: orderId } });
    if (!order) return;
    const letters = await this.lettersRepo.find({ where: { orderId } });
    const statuses = letters.map((letter) => letter.status);
    if (statuses.length && statuses.every((status) => status === SprintMailLetterStatus.DELIVERED)) {
      order.status = SprintMailOrderStatus.DELIVERED;
    } else if (statuses.some((status) => status === SprintMailLetterStatus.FAILED)) {
      order.status = SprintMailOrderStatus.FAILED;
    } else if (statuses.some((status) => status === SprintMailLetterStatus.IN_TRANSIT)) {
      order.status = SprintMailOrderStatus.IN_TRANSIT;
    } else if (statuses.some((status) => status === SprintMailLetterStatus.SUBMITTED)) {
      order.status = SprintMailOrderStatus.SUBMITTED;
    } else if (statuses.some((status) => status === SprintMailLetterStatus.PAID)) {
      order.status = SprintMailOrderStatus.PAID;
    }
    await this.ordersRepo.save(order);
  }
}
