import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CardOffer, CardOfferType } from './entities/card-offer.entity';
import { CardStackItem, StackItemStatus } from './entities/card-stack-item.entity';
import { CardClick } from './entities/card-click.entity';

export const STACK_LIMIT = 10;

/** Wave sizes for the sequenced application plan. */
const WAVES = [
  { wave: 1, size: 2, label: 'Apply now', daysOut: 0 },
  { wave: 2, size: 2, label: 'After ~30 days', daysOut: 30 },
  { wave: 3, size: 3, label: 'After ~60–90 days', daysOut: 75 },
  { wave: 4, size: 3, label: 'After ~120 days', daysOut: 120 },
];

@Injectable()
export class CardOffersService {
  private readonly logger = new Logger(CardOffersService.name);

  constructor(
    @InjectRepository(CardOffer)
    private readonly offers: Repository<CardOffer>,
    @InjectRepository(CardStackItem)
    private readonly stack: Repository<CardStackItem>,
    @InjectRepository(CardClick)
    private readonly clicks: Repository<CardClick>,
  ) {}

  /** Public shape — payout economics and raw destinations stay server-side; clicks resolve through the tracked endpoint. */
  private presentOffer(o: CardOffer) {
    const { payoutText: _payoutText, affiliateUrl: _affiliateUrl, ...offer } = o;
    return offer;
  }

  async catalog(userId: string) {
    const offers = await this.offers.find({
      where: { active: true, type: In([CardOfferType.PERSONAL, CardOfferType.BUSINESS]) },
      order: { sortOrder: 'ASC', productName: 'ASC' },
    });
    const items = await this.stack.find({ where: { userId } });
    const byOffer = new Map(items.map((i) => [i.offerId, i]));
    return {
      offers: offers.map((o) => ({
        ...this.presentOffer(o),
        inStack: byOffer.has(o.id),
        stackStatus: byOffer.get(o.id)?.status ?? null,
      })),
      stackCount: items.filter((i) => i.status === StackItemStatus.QUEUED).length,
      stackLimit: STACK_LIMIT,
    };
  }

  /**
   * Secondary offer shelf for the credit-monitoring dashboard. Monitoring
   * offers are deliberately separate from the card-stack catalog so a
   * non-card partner product can never occupy a card-application slot.
   */
  async shelf() {
    const offers = await this.offers.find({
      where: { active: true, type: In([CardOfferType.MONITORING, CardOfferType.PERSONAL]) },
      order: { sortOrder: 'ASC', productName: 'ASC' },
    });
    return {
      monitoring: offers
        .filter((o) => o.type === CardOfferType.MONITORING)
        .map((o) => this.presentOffer(o)),
      builders: offers
        .filter((o) => o.type === CardOfferType.PERSONAL)
        .map((o) => this.presentOffer(o)),
    };
  }

  async addToStack(userId: string, offerId: string) {
    const offer = await this.offers.findOne({ where: { id: offerId, active: true } });
    if (!offer) throw new NotFoundException('Offer not found');
    const existing = await this.stack.findOne({ where: { userId, offerId } });
    if (existing) return existing;
    const count = await this.stack.count({ where: { userId } });
    if (count >= STACK_LIMIT) {
      throw new BadRequestException(
        `Your stack holds at most ${STACK_LIMIT} cards — remove one before adding another`,
      );
    }
    const maxPos = await this.stack
      .createQueryBuilder('s')
      .select('MAX(s.position)', 'max')
      .where('s.userId = :userId', { userId })
      .getRawOne();
    const item = this.stack.create({
      userId,
      offerId,
      position: (maxPos?.max ?? -1) + 1,
    });
    return this.stack.save(item);
  }

  async removeFromStack(userId: string, offerId: string) {
    await this.stack.delete({ userId, offerId });
    return { removed: true };
  }

  async updateStatus(userId: string, offerId: string, status: StackItemStatus) {
    const item = await this.stack.findOne({ where: { userId, offerId } });
    if (!item) throw new NotFoundException('Not in your stack');
    item.status = status;
    return this.stack.save(item);
  }

  /**
   * Sequenced application plan. Wave 1 shrinks to a single card when the
   * user's recent inquiry load is heavy — mass simultaneous applications
   * both hurt scores and trigger issuer auto-denials, so the plan never
   * recommends more than 2 at once.
   */
  async plan(userId: string, activeInquiries: number | null) {
    const items = await this.stack.find({
      where: { userId, status: StackItemStatus.QUEUED },
      order: { position: 'ASC' },
    });
    if (!items.length) return { waves: [], note: null };
    const offers = await this.offers.find({ where: { id: In(items.map((i) => i.offerId)) } });
    const byId = new Map(offers.map((o) => [o.id, o]));

    const heavyLoad = activeInquiries != null && activeInquiries >= 4;
    const waves: any[] = [];
    let idx = 0;
    for (const w of WAVES) {
      if (idx >= items.length) break;
      const size = w.wave === 1 && heavyLoad ? 1 : w.size;
      const slice = items.slice(idx, idx + size);
      if (!slice.length) break;
      const date = new Date(Date.now() + w.daysOut * 86400000);
      waves.push({
        wave: w.wave,
        label: w.label,
        applyBy: w.daysOut === 0 ? null : date.toISOString().slice(0, 10),
        cards: slice.map((i) => {
          const o = byId.get(i.offerId);
          return o
            ? { offerId: o.id, issuer: o.issuer, productName: o.productName, type: o.type, prequalUrl: o.prequalUrl, stackItemId: i.id }
            : null;
        }).filter(Boolean),
      });
      idx += size;
    }
    return {
      waves,
      note: heavyLoad
        ? 'Your report shows a heavy recent inquiry load — the plan starts with a single application because issuers often auto-deny when they see a burst of recent pulls.'
        : 'Never more than 2 applications at once — a burst of simultaneous hard inquiries costs score points and can trigger automatic denials.',
    };
  }

  /** Record a click-out and hand back the destination URL. */
  async click(userId: string | null, offerId: string, kind: 'apply' | 'prequal' | 'visit') {
    const offer = await this.offers.findOne({ where: { id: offerId, active: true } });
    if (!offer) throw new NotFoundException('Offer not found');
    const url = kind === 'prequal' ? offer.prequalUrl : offer.affiliateUrl;
    if (!url) throw new NotFoundException('No link available for this offer yet');
    await this.clicks.save(this.clicks.create({ offerId, userId, kind }));
    return { url };
  }
}
