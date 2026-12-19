import { Injectable, Logger, NotFoundException, BadRequestException, ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Provider } from '../entities/provider.entity';
import { ExclusiveWaitlistEntry } from '../entities/exclusive-waitlist.entity';
import { CrmService } from '../crm/crm.service';
import { EmailService } from '../email/email.service';

@Injectable()
export class ProvidersService {
  private readonly logger = new Logger(ProvidersService.name);
  /** Password-setup links issued on approval expire after 72 hours. */
  private static readonly SETUP_TOKEN_TTL_MS = 72 * 60 * 60 * 1000;
  private static readonly UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  constructor(
    @InjectRepository(Provider)
    private providersRepository: Repository<Provider>,
    @InjectRepository(ExclusiveWaitlistEntry)
    private waitlistRepository: Repository<ExclusiveWaitlistEntry>,
    private crmService: CrmService,
    private emailService: EmailService,
  ) {}

  /**
   * Fields a provider is allowed to set/update on their own profile.
   * Sensitive internal fields (status, creditBalance, leadPrice,
   * subscriptionType, stripe IDs, email, password) are intentionally
   * excluded — email/password changes need a dedicated verified flow, and
   * billing/status fields are admin-managed.
   */
  private static readonly SELF_SERVICE_FIELDS: (keyof Provider)[] = [
    'companyName',
    'contactName',
    'phone',
    'website',
    'logoUrl',
    'description',
    'serviceTypes',
    'debtTypes',
    'statesServed',
    'minDebtAmount',
    'maxDebtAmount',
    'feePercentage',
    'feeStructure',
    'bbbRating',
    'yearsInBusiness',
    'isAfccMember',
    'isIapdaMember',
    'isAcceptingLeads',
  ];

  private static normalizePublicWebsite(website?: string): string | undefined {
    if (typeof website !== 'string' || !website.trim()) return undefined;
    const trimmed = website.trim();
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const url = new URL(withScheme);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) return undefined;
      return url.toString();
    } catch {
      return undefined;
    }
  }

  /** Pick only self-service profile fields from an arbitrary payload. */
  private pickSelfServiceFields(data: Partial<Provider>): Partial<Provider> {
    const picked: Partial<Provider> = {};
    for (const key of ProvidersService.SELF_SERVICE_FIELDS) {
      if (data[key] !== undefined) {
        (picked as Record<string, unknown>)[key] = data[key];
      }
    }
    return picked;
  }

  /**
   * Strip internal/billing fields for public (unauthenticated) responses.
   * Consumers legitimately see business contact info and service details,
   * but never credit balances, Stripe IDs, subscription state, or lead pricing.
   */
  private toPublicProvider(provider: Partial<Provider>): Partial<Provider> {
    const {
      password: _password,
      stripeCustomerId: _stripeCustomerId,
      stripeSubscriptionId: _stripeSubscriptionId,
      subscriptionStatus: _subscriptionStatus,
      subscriptionTier: _subscriptionTier,
      subscriptionSeats: _subscriptionSeats,
      currentPeriodEnd: _currentPeriodEnd,
      cancelAtPeriodEnd: _cancelAtPeriodEnd,
      creditBalance: _creditBalance,
      leadPrice: _leadPrice,
      subscriptionType: _subscriptionType,
      emailVerified: _emailVerified,
      passwordSetupToken: _pst,
      passwordSetupExpires: _pse,
      planInterest: _pi,
      email: _email,
      status: _status,
      isAcceptingLeads: _isAcceptingLeads,
      listingActive: _listingActive,
      featuredRegions: _featuredRegions,
      featuredUntil: _featuredUntil,
      directoryViews: _directoryViews,
      directoryClicks: _directoryClicks,
      directoryWebsiteClicks: _directoryWebsiteClicks,
      directoryPhoneClicks: _directoryPhoneClicks,
      ...publicFields
    } = provider;
    publicFields.website = ProvidersService.normalizePublicWebsite(provider.website);
    // Expired placements must not display the paid badge — the tier label is
    // only honest while the subscription is live.
    if (
      provider.featuredUntil &&
      new Date(provider.featuredUntil).getTime() < Date.now() &&
      publicFields.featuredTier
    ) {
      publicFields.featuredTier = null;
    }
    return publicFields;
  }

  async createProvider(data: Partial<Provider> & { password: string }) {
    const existing = await this.providersRepository.findOne({ where: { email: data.email } });
    if (existing) throw new ConflictException('A provider with this email already exists');

    const hashed = await bcrypt.hash(data.password, 10);
    const provider = this.providersRepository.create({
      ...this.pickSelfServiceFields(data),
      email: data.email,
      password: hashed,
      status: 'pending',
    });
    const saved = await this.providersRepository.save(provider);
    const { password: _, ...result } = saved;

    // Sync provider to CRM as a new client/prospect
    try {
      await this.crmService.createClient({
        firstName: saved.companyName,
        lastName: 'Provider',
        email: saved.email,
        phone: saved.phone,
        company: saved.companyName,
        source: 'provider_signup',
        userId: 'system',
        groupId: saved.id,
        assignedTo: saved.id,
      });
    } catch (error) {
      this.logger.error(`CRM sync failed for provider ${saved.id}: ${error}`);
    }

    return result;
  }

  /**
   * Lightweight enrollment (POST /providers/enroll) — no password. Creates a
   * providers row in 'pending_review'; on admin approval the provider gets a
   * one-time emailed setup link to choose a password and activate portal
   * access. Also used by the partner-outreach pipeline (tools/provider-invite).
   */
  async enrollProvider(data: Partial<Provider> & { planInterest?: string }) {
    const email = (data.email || '').trim().toLowerCase();
    if (!email) throw new BadRequestException('Email is required');

    const existing = await this.providersRepository.findOne({ where: { email } });
    if (existing) {
      if (existing.status === 'rejected') {
        // A previously-rejected applicant may re-apply — re-open for review.
        await this.providersRepository.update(existing.id, {
          ...this.pickSelfServiceFields(data),
          planInterest: data.planInterest,
          status: 'pending_review',
        });
        const updated = await this.getProviderById(existing.id);
        return { ...this.toPublicProvider(updated), reapply: true };
      }
      throw new ConflictException('A provider with this email already exists');
    }

    const provider = this.providersRepository.create({
      ...this.pickSelfServiceFields(data),
      email,
      planInterest: data.planInterest,
      status: 'pending_review',
    });
    const saved = await this.providersRepository.save(provider);
    const result = this.toPublicProvider(saved);

    // CRM prospect record — same pattern as signup.
    try {
      await this.crmService.createClient({
        firstName: saved.contactName || saved.companyName,
        lastName: 'Provider',
        email: saved.email,
        phone: saved.phone,
        company: saved.companyName,
        source: 'provider_enroll',
        userId: 'system',
        groupId: saved.id,
        assignedTo: saved.id,
      });
    } catch (error) {
      this.logger.error(`CRM sync failed for enrolled provider ${saved.id}: ${error}`);
    }

    // Fire-and-forget confirmation — enrollment must succeed even if the
    // transactional provider is down.
    this.emailService
      .sendProviderEnrollmentReceived(saved.email, saved.companyName, saved.contactName)
      .catch((err) =>
        this.logger.error(
          `Enrollment confirmation email failed for ${saved.email}: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );

    return result;
  }

  /**
   * Anonymous-safe network stat for the public /providers page.
   * Only exposes aggregate counts — never provider records.
   */
  async getPublicCounts(): Promise<{ active: number }> {
    const active = await this.providersRepository.count({ where: { status: 'active' } });
    return { active };
  }

  /**
   * Issue a one-time password-setup token (used by admin approval when the
   * provider enrolled without a password). Returns the raw token.
   */
  async createPasswordSetupToken(providerId: string): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    await this.providersRepository.update(providerId, {
      passwordSetupToken: token,
      passwordSetupExpires: new Date(Date.now() + ProvidersService.SETUP_TOKEN_TTL_MS),
    });
    return token;
  }

  /**
   * Redeem a password-setup token and set the provider's portal password.
   * Reaching this endpoint proves inbox access, so the email is marked
   * verified at the same time.
   */
  async setPasswordWithToken(token: string, password: string): Promise<{ success: true }> {
    // Directory claim tokens bind the proposed email to the random secret.
    // Store only a digest, and never accept that stored digest as a bearer token.
    if (typeof token !== 'string' || token.startsWith('claim:')) {
      throw new BadRequestException('This setup link is invalid or has expired');
    }
    const isClaim = token.startsWith('claim.');
    const lookupToken = isClaim ? `claim:${crypto.createHash('sha256').update(token).digest('hex')}` : token;
    const provider = await this.providersRepository.findOne({
      where: { passwordSetupToken: lookupToken },
    });
    if (
      !provider ||
      !provider.passwordSetupExpires ||
      provider.passwordSetupExpires.getTime() < Date.now()
    ) {
      throw new BadRequestException('This setup link is invalid or has expired');
    }

    if (isClaim) {
      const parts = token.split('.');
      if (parts.length !== 3) throw new BadRequestException('Invalid claim link');
      const email = Buffer.from(parts[2], 'base64url').toString('utf8');
      const existing = await this.providersRepository.findOne({ where: { email } });
      if (existing && existing.id !== provider.id) throw new ConflictException('Email already in use');
      // Only verified inbox possession transfers a seeded listing's identity.
      provider.email = email;
    }
    provider.password = await bcrypt.hash(password, 10);
    // Must be null, not undefined — save() skips undefined columns and the
    // token would remain redeemable forever.
    provider.passwordSetupToken = null;
    provider.passwordSetupExpires = null;
    if (provider.serviceTypes?.includes('bankruptcy') && provider.status !== 'pending_review') {
      // Inbox verification is not bar/firm verification: new applicants stay hidden.
      provider.listingActive = true;
      if (!provider.slug) {
        provider.slug = (provider.companyName || 'provider').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
          + '-' + provider.id.slice(0, 6);
      }
    }
    provider.emailVerified = true;
    const redeemed = await this.providersRepository.update(
      { id: provider.id, passwordSetupToken: lookupToken },
      {
        email: provider.email, password: provider.password, emailVerified: true,
        passwordSetupToken: null, passwordSetupExpires: null,
        listingActive: provider.listingActive, slug: provider.slug,
      },
    );
    if (!redeemed.affected) throw new BadRequestException('This setup link is invalid or has expired');

    this.logger.log(`Provider ${provider.id} set a password via setup link`);
    return { success: true };
  }

  async getAllActiveProviders(filters?: { debtType?: string; state?: string; minDebt?: number }) {
    const qb = this.providersRepository
      .createQueryBuilder('p')
      .where('p.status = :status', { status: 'active' })
      .andWhere('p.isAcceptingLeads = true');

    if (filters?.minDebt) {
      qb.andWhere('p.minDebtAmount <= :minDebt', { minDebt: filters.minDebt });
    }

    const providers = await qb.orderBy('p.avgRating', 'DESC').getMany();
    return providers.map((p) => this.toPublicProvider(p));
  }

  async getProviderById(id: string) {
    const provider = await this.providersRepository.findOne({ where: { id } });
    if (!provider) throw new NotFoundException('Provider not found');
    const { password: _, ...result } = provider;
    return result;
  }

  /** Public-safe single provider lookup (internal/billing fields stripped). */
  async getPublicProviderById(id: string) {
    if (!ProvidersService.UUID_RE.test(id)) throw new NotFoundException('Provider not found');
    const provider = await this.getProviderById(id);
    return this.toPublicProvider(provider);
  }

  async getProviderByEmail(email: string) {
    return this.providersRepository.findOne({ where: { email } });
  }

  async updateProvider(id: string, data: Partial<Provider>) {
    // Only whitelisted self-service fields may be updated through this path.
    // This prevents privilege escalation (status, creditBalance, leadPrice,
    // subscriptionType, Stripe IDs) and accidentally storing a plaintext
    // password — password/email changes require a dedicated verified flow.
    const safe = this.pickSelfServiceFields(data);
    if (Object.keys(safe).length === 0) {
      return this.getProviderById(id);
    }
    await this.providersRepository.update(id, safe);
    return this.getProviderById(id);
  }

  /**
   * Privileged billing/system-field update — used ONLY by Stripe webhook
   * handlers and staff tooling, never by self-service routes. The whitelist
   * in updateProvider strips these fields by design; billing activation must
   * not flow through it.
   */
  async updateBillingFields(
    id: string,
    // undefined means "leave unchanged"; null means "clear the column" —
    // cancellation paths depend on the distinction.
    data: {
      [K in
        | 'featuredTier'
        | 'featuredRegions'
        | 'featuredUntil'
        | 'listingActive'
        | 'slug'
        | 'stripeCustomerId'
        | 'stripeSubscriptionId'
        | 'subscriptionStatus'
        | 'subscriptionTier'
        | 'subscriptionSeats'
        | 'currentPeriodEnd'
        | 'cancelAtPeriodEnd'
        | 'subscriptionType'
        | 'isAcceptingLeads']?: Provider[K] | null;
    },
  ) {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) clean[k] = v;
    }
    if (Object.keys(clean).length > 0) {
      await this.providersRepository.update(id, clean as Partial<Provider>);
    }
    return this.getProviderById(id);
  }

  async deductCredit(id: string, amount: number) {
    await this.providersRepository.decrement({ id }, 'creditBalance', amount);
  }

  async addCredit(id: string, amount: number) {
    await this.providersRepository.increment({ id }, 'creditBalance', amount);
  }

  async getProviderStats(id: string) {
    const provider = await this.getProviderById(id);
    return {
      creditBalance: provider.creditBalance,
      successfulSettlements: provider.successfulSettlements,
      avgRating: provider.avgRating,
      reviewCount: provider.reviewCount,
      isAcceptingLeads: provider.isAcceptingLeads,
    };
  }

  /* ---------------- attorney directory (flat-rate listings) ---------------- */

  private slugify(name: string): string {
    return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  }

  /** Normalize a city label for exclusivity matching — lowercase, trimmed, collapsed whitespace. */
  static normalizeCity(city?: string | null): string {
    return (city || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /**
   * The attorney currently holding an active exclusive for a city, if any.
   * Active means featured_tier = 'exclusive', matching normalized city in
   * featured_regions, and not expired (featured_until null = legacy active,
   * or in the future).
   */
  async getExclusiveHolder(city: string): Promise<Provider | null> {
    const normalized = ProvidersService.normalizeCity(city);
    if (!normalized) return null;
    const holders = await this.providersRepository
      .createQueryBuilder('p')
      .where("p.featured_tier = 'exclusive'")
      .andWhere('(p.featured_until IS NULL OR p.featured_until > :now)', { now: new Date() })
      .getMany();
    return (
      holders.find((h) =>
        (h.featuredRegions || []).some((r) => ProvidersService.normalizeCity(r) === normalized),
      ) ?? null
    );
  }

  /** Public directory: listing_active providers, featured tiers first. */
  async getDirectory(query: { type?: string; state?: string; city?: string }) {
    const qb = this.providersRepository.createQueryBuilder('p')
      .where('p.listing_active = true');
    if (query.type === 'attorney') {
      qb.andWhere('p."serviceTypes" LIKE \'%bankruptcy%\'');
    }
    if (query.state) {
      qb.andWhere('p."statesServed" LIKE :st', { st: `%${query.state}%` });
    }
    if (query.city) {
      qb.andWhere('p.city ILIKE :ct', { ct: `%${query.city}%` });
    }
    // Expired placements (featured_until in the past) sort as free — the tier
    // badge is only honest while the subscription is live.
    qb.orderBy(
      `CASE
        WHEN p.featured_until IS NOT NULL AND p.featured_until < NOW() THEN 3
        WHEN p.featured_tier = 'exclusive' THEN 0
        WHEN p.featured_tier = 'featured' THEN 1
        WHEN p.featured_tier = 'founding' THEN 2
        ELSE 3 END`,
      'ASC',
    )
      .addOrderBy('p."avgRating"', 'DESC', 'NULLS LAST')
      .addOrderBy('p.created_at', 'DESC');
    const rows = await qb.getMany();
    return { items: rows.map((r) => this.toPublicProvider(r)), total: rows.length };
  }

  /** Public attorney profile by slug — increments view count. */
  async getAttorneyBySlug(slug: string) {
    const provider = await this.providersRepository.findOne({ where: { slug, listingActive: true } });
    if (!provider) throw new NotFoundException('Listing not found');
    this.providersRepository.increment({ id: provider.id }, 'directoryViews', 1).catch(() => {});
    return this.toPublicProvider(provider);
  }

  /** Public: record a contact click-through (email/phone/website tap). */
  async trackDirectoryClick(slug: string, target?: 'website' | 'phone') {
    const provider = await this.providersRepository.findOne({ where: { slug, listingActive: true } });
    if (!provider) throw new NotFoundException('Listing not found');
    await this.providersRepository.increment({ id: provider.id }, 'directoryClicks', 1);
    // Per-target counters let listing-stats break down website vs phone taps.
    // Unknown/absent targets only bump the aggregate, matching legacy callers.
    if (target === 'website' || target === 'phone') {
      const targetField = target === 'website' ? 'directoryWebsiteClicks' : 'directoryPhoneClicks';
      await this.providersRepository.increment({ id: provider.id }, targetField, 1);
    }
    return { ok: true };
  }

  /**
   * Attorney claims their listing: email → password-setup token → emailed link.
   * If the provider row doesn't exist yet, create a pending attorney stub so
   * they can complete their profile after claiming.
   */
  async claimDirectoryListing(email: string) {
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new BadRequestException('A valid email is required');
    }
    const normalized = email.trim().toLowerCase();
    if (normalized.startsWith('unclaimed+')) throw new BadRequestException('Use your firm email');
    let provider = await this.providersRepository.findOne({ where: { email: normalized } });
    if (!provider) {
      const domain = normalized.split('@')[1];
      const sharedDomains = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'aol.com', 'icloud.com', 'live.com', 'proton.me', 'protonmail.com']);
      if (!sharedDomains.has(domain)) {
        const candidates = await this.providersRepository
          .createQueryBuilder('p')
          .where("p.email LIKE 'unclaimed+%'")
          .andWhere('p.listing_active = true')
          .andWhere('p."serviceTypes" LIKE :service', { service: '%bankruptcy%' })
          .getMany();
        const matches = candidates.filter((candidate) => {
          try {
            const website = new URL(candidate.website || '');
            return ['http:', 'https:'].includes(website.protocol) && website.hostname.toLowerCase().replace(/^www\./, '') === domain;
          } catch { return false; }
        });
        // Ambiguous domains require review, never pick an arbitrary firm.
        if (matches.length === 1) provider = matches[0];
      }
    }
    if (!provider) {
      provider = this.providersRepository.create({
        email: normalized,
        companyName: normalized.split('@')[0],
        serviceTypes: ['bankruptcy'],
        status: 'pending_review',
        slug: this.slugify(normalized.split('@')[0]) + '-' + crypto.randomBytes(3).toString('hex'),
      });
      provider = await this.providersRepository.save(provider);
    }
    const token = `claim.${crypto.randomBytes(32).toString('hex')}.${Buffer.from(normalized).toString('base64url')}`;
    await this.providersRepository.update(provider.id, {
      passwordSetupToken: `claim:${crypto.createHash('sha256').update(token).digest('hex')}`,
      passwordSetupExpires: new Date(Date.now() + ProvidersService.SETUP_TOKEN_TTL_MS),
    });
    const link = `https://settleinpeace.com/providers/set-password?token=${encodeURIComponent(token)}`;
    const sent = await this.emailService.sendEmail(
        normalized,
        'Claim your Settle In Peace attorney listing',
        `<p>Claim your listing to manage your public profile and upgrade to Featured placement.</p>
         <p><a href="${link}">Claim my listing</a> (expires in 72 hours)</p>`,
      );
    if (!sent) throw new ServiceUnavailableException('Unable to send claim email. Please try again later.');
    return { ok: true };
  }

  /** Provider portal: listing performance stats (views/clicks/tier). */
  async getListingStats(providerId: string) {
    const p = await this.providersRepository.findOne({ where: { id: providerId } });
    if (!p) throw new NotFoundException('Provider not found');
    return {
      listingActive: p.listingActive,
      featuredTier: p.featuredTier,
      featuredRegions: p.featuredRegions,
      featuredUntil: p.featuredUntil,
      views: p.directoryViews,
      clicks: p.directoryClicks,
      websiteClicks: p.directoryWebsiteClicks ?? 0,
      phoneClicks: p.directoryPhoneClicks ?? 0,
      slug: p.slug,
    };
  }

  /* ---------------- city-exclusive waitlist ---------------- */

  /**
   * Register interest in a taken City Exclusive. Idempotent per provider+city
   * (unique index) — rejoining just refreshes nothing and reports position.
   */
  async joinExclusiveWaitlist(providerId: string, city: string) {
    const normalized = ProvidersService.normalizeCity(city);
    if (!normalized) throw new BadRequestException('A city is required');
    const provider = await this.providersRepository.findOne({ where: { id: providerId } });
    if (!provider) throw new NotFoundException('Provider not found');

    // Pointless to waitlist a city that is actually available.
    const holder = await this.getExclusiveHolder(city);
    if (!holder || holder.id === providerId) {
      return { ok: true, waitlisted: false, reason: 'available' };
    }

    const existing = await this.waitlistRepository.findOne({
      where: { providerId, cityNormalized: normalized },
    });
    if (!existing) {
      await this.waitlistRepository.save(
        this.waitlistRepository.create({
          providerId,
          email: provider.email,
          city: city.trim(),
          cityNormalized: normalized,
        }),
      );
    }
    return { ok: true, waitlisted: true, city: city.trim() };
  }

  /**
   * Notify the oldest un-notified waitlist entry that a city's exclusive has
   * lapsed. Called from Stripe cancellation/expiry paths. One-shot per entry;
   * purchase still goes through the normal flat-rate checkout.
   */
  async notifyExclusiveWaitlist(city: string) {
    const normalized = ProvidersService.normalizeCity(city);
    if (!normalized) return;
    const next = await this.waitlistRepository.findOne({
      where: { cityNormalized: normalized, notifiedAt: IsNull() },
      order: { createdAt: 'ASC' },
    });
    if (!next) return;
    const sent = await this.emailService.sendEmail(
      next.email,
      `City Exclusive available: ${next.city}`,
      `<p>The City Exclusive placement for <b>${next.city}</b> in the Settle In Peace bankruptcy-attorney directory is now available.</p>
       <p>Placements are first-come at the flat monthly rate — <a href="https://settleinpeace.com/portal/listing">upgrade from your portal</a>.</p>`,
    );
    if (sent) {
      await this.waitlistRepository.update(next.id, { notifiedAt: new Date() });
    }
  }
}
