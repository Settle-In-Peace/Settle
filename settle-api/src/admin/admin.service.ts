import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { Repository, FindManyOptions, In, IsNull, Not } from 'typeorm';
import { Provider } from '../entities/provider.entity';
import { Lead } from '../entities/lead.entity';
import { Match } from '../entities/match.entity';
import { User } from '../entities/user.entity';
import { NurtureSequence } from '../close-flow/nurture-sequence.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { EmailService } from '../email/email.service';
import { MatchingService } from '../matching/matching.service';
import { ProvidersService } from '../providers/providers.service';

type SafeProvider = Omit<Provider, 'password'>;

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectRepository(Provider)
    private providersRepository: Repository<Provider>,
    @InjectRepository(CreditMonitorEnrollment)
    private creditEnrollments: Repository<CreditMonitorEnrollment>,
    @InjectRepository(Lead)
    private leadsRepository: Repository<Lead>,
    @InjectRepository(Match)
    private matchesRepository: Repository<Match>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(NurtureSequence)
    private nurtureRepository: Repository<NurtureSequence>,
    private emailService: EmailService,
    private matchingService: MatchingService,
    private providersService: ProvidersService,
    private jwtService: JwtService,
  ) {}

  /** List all providers regardless of status. */
  async getAllProviders(): Promise<SafeProvider[]> {
    const providers = await this.providersRepository.find({
      order: { createdAt: 'DESC' },
    });
    return providers.map(this.stripPassword);
  }

  /** List providers awaiting approval — both self-serve signups ('pending')
   *  and lightweight enrollments ('pending_review'). */
  async getPendingProviders(): Promise<SafeProvider[]> {
    const providers = await this.providersRepository.find({
      where: { status: In(['pending', 'pending_review']) },
      order: { createdAt: 'ASC' },
    });
    return providers.map(this.stripPassword);
  }

  /** Approve a provider - sets status to 'active' and sends approval email.
   *  Enrollees without a password get a one-time setup link in the email so
   *  they can activate portal access themselves. */
  async approveProvider(id: string): Promise<SafeProvider> {
    const provider = await this.findProviderOrFail(id);

    if (provider.status === 'active') {
      throw new BadRequestException('Provider is already active');
    }

    provider.status = 'active';
    provider.emailVerified = true;
    const saved = await this.providersRepository.save(provider);

    // Passwordless enrollees can't log in until they set a password —
    // issue a one-time setup token and link it in the approval email.
    let setupUrl: string | undefined;
    if (!saved.password) {
      try {
        const token = await this.providersService.createPasswordSetupToken(saved.id);
        const frontendUrl = process.env.FRONTEND_URL || 'https://settleinpeace.com';
        setupUrl = `${frontendUrl}/providers/set-password?token=${token}`;
      } catch (err) {
        this.logger.error(
          `Failed to issue password setup token for provider ${saved.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // Fire-and-forget email - don't block the response on email delivery.
    this.emailService
      .sendProviderApprovalEmail(saved.email, saved.companyName, setupUrl)
      .then((ok) => {
        if (!ok) {
          this.logger.warn(`Approval email may not have been delivered to ${saved.email}`);
        }
      })
      .catch((err) =>
        this.logger.error(`Failed to send approval email: ${err instanceof Error ? err.message : String(err)}`),
      );

    this.logger.log(`Provider ${id} (${saved.companyName}) approved`);
    return this.stripPassword(saved);
  }

  /** Reject a provider - sets status to 'rejected' and sends rejection email. */
  async rejectProvider(id: string, reason?: string): Promise<SafeProvider> {
    const provider = await this.findProviderOrFail(id);

    provider.status = 'rejected';
    const saved = await this.providersRepository.save(provider);

    this.emailService
      .sendProviderRejectionEmail(saved.email, saved.companyName, reason)
      .then((ok) => {
        if (!ok) {
          this.logger.warn(`Rejection email may not have been delivered to ${saved.email}`);
        }
      })
      .catch((err) =>
        this.logger.error(`Failed to send rejection email: ${err instanceof Error ? err.message : String(err)}`),
      );

    this.logger.log(`Provider ${id} (${saved.companyName}) rejected`);
    return this.stripPassword(saved);
  }

  /** Suspend a provider - sets status to 'suspended'. */
  async suspendProvider(id: string): Promise<SafeProvider> {
    const provider = await this.findProviderOrFail(id);

    if (provider.status === 'suspended') {
      throw new BadRequestException('Provider is already suspended');
    }

    provider.status = 'suspended';
    const saved = await this.providersRepository.save(provider);

    this.logger.log(`Provider ${id} (${saved.companyName}) suspended`);
    return this.stripPassword(saved);
  }

  // --- lead & match admin endpoints ---

  /** Admin: list all leads with pagination (filter by status). */
  async getAllLeads(page = 1, limit = 20, status?: string) {
    const skip = (page - 1) * limit;
    const options: FindManyOptions<Lead> = {
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    };
    if (status) {
      options.where = { status };
    }
    const [data, total] = await this.leadsRepository.findAndCount(options);
    return { data, total, page, limit };
  }

  /** Admin: lead statistics (total, by status, by quality score range, conversion rate). */
  async getLeadStats() {
    const total = await this.leadsRepository.count();
    const byStatus: Record<string, number> = {};
    const statuses = ['new', 'available', 'sold', 'converted', 'rejected', 'expired'];
    for (const s of statuses) {
      byStatus[s] = await this.leadsRepository.count({ where: { status: s } });
    }

    const byQualityRange: Record<string, number> = {
      '0-25': await this.leadsRepository.createQueryBuilder('l').where('l.quality_score >= 0 AND l.quality_score < 25').getCount(),
      '25-50': await this.leadsRepository.createQueryBuilder('l').where('l.quality_score >= 25 AND l.quality_score < 50').getCount(),
      '50-75': await this.leadsRepository.createQueryBuilder('l').where('l.quality_score >= 50 AND l.quality_score < 75').getCount(),
      '75-100': await this.leadsRepository.createQueryBuilder('l').where('l.quality_score >= 75 AND l.quality_score <= 100').getCount(),
    };

    const sold = byStatus['sold'] || 0;
    const converted = byStatus['converted'] || 0;
    const conversionRate = total > 0 ? Number(((sold / total) * 100).toFixed(2)) : 0;
    const successRate = sold > 0 ? Number(((converted / sold) * 100).toFixed(2)) : 0;

    return { total, byStatus, byQualityRange, conversionRate, successRate };
  }

  /** Admin: manually assign a lead to a provider (optionally at a custom price). */
  async manualAssignLead(leadId: string, providerId: string, price?: number) {
    const lead = await this.leadsRepository.findOne({ where: { id: leadId } });
    if (!lead) throw new NotFoundException('Lead not found');

    const provider = await this.providersRepository.findOne({ where: { id: providerId } });
    if (!provider) throw new NotFoundException('Provider not found');

    const salePrice = price ?? this.calculateLeadPrice(lead);

    await this.leadsRepository.update(leadId, {
      status: 'sold',
      purchasedBy: providerId,
      salePrice,
      purchasedAt: new Date(),
    });

    // Update any existing match record to 'purchased'
    const match = await this.matchesRepository.findOne({ where: { leadId, providerId } });
    if (match) {
      match.status = 'purchased';
      await this.matchesRepository.save(match);
    }

    // Notify the provider — a manual assignment is a lead delivery, so they
    // get the same contact-details email as a portal purchase. Fire-and-forget.
    this.emailService
      .sendLeadPurchaseConfirmation(provider, lead, salePrice)
      .catch((err) =>
        this.logger.error(
          `Failed to send lead-assignment email to provider ${providerId}: ${err instanceof Error ? err.message : String(err)}`,
        ),
      );

    this.logger.log(`Lead ${leadId} manually assigned to provider ${providerId} at price ${salePrice}`);
    return this.leadsRepository.findOne({ where: { id: leadId } });
  }

  /** Admin: adjust a provider's credit balance (positive or negative amount). */
  async adjustProviderCredits(providerId: string, amount: number, reason?: string) {
    const provider = await this.findProviderOrFail(providerId);
    const newBalance = Number(provider.creditBalance) + amount;
    if (newBalance < 0) {
      throw new BadRequestException('Resulting credit balance cannot be negative');
    }
    await this.providersRepository.update(providerId, { creditBalance: newBalance });
    this.logger.log(`Adjusted credits for provider ${providerId} by ${amount} (reason: ${reason ?? 'n/a'})`);
    return this.stripPassword(await this.findProviderOrFail(providerId));
  }

  /** Admin: view all matches with pagination. */
  async getAllMatches(page = 1, limit = 20) {
    return this.matchingService.getAllMatches(page, limit);
  }

  // --- sales agents ---

  /** List users, optionally filtered by role. */

  /**
   * Mint a short-lived support-impersonation token so an admin can view a
   * user's account exactly as the user sees it. Security properties:
   *  - 30-minute expiry, no refresh path (no sid claim -> no session row)
   *  - amr: ['impersonation'] — fails MfaGuard, so passkey-gated credit-bureau
   *    surfaces stay closed even inside an impersonated session
   *  - every mint is audit-logged (admin_impersonation_logs)
   *  - admin accounts cannot be impersonated
   */
  async impersonateUser(
    adminUserId: string,
    targetUserId: string,
    reqInfo?: { ipAddress?: string; userAgent?: string },
  ) {
    const target = await this.usersRepository.findOne({ where: { id: targetUserId } });
    if (!target) throw new NotFoundException('User not found');
    if (target.role === 'admin') {
      throw new BadRequestException('Admin accounts cannot be impersonated');
    }
    if ((target as any).deletedAt) {
      throw new BadRequestException('Deleted accounts cannot be impersonated');
    }

    const payload = {
      sub: target.id,
      email: target.email,
      role: target.role || 'customer',
      firstName: target.firstName,
      lastName: target.lastName,
      phone: target.phone,
      amr: ['impersonation'],
      impersonatedBy: adminUserId,
    };
    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '30m',
      secret: process.env.JWT_SECRET,
      algorithm: 'HS256',
    });

    await this.usersRepository.query(
      `INSERT INTO "admin_impersonation_logs" ("admin_user_id", "target_user_id", "ip_address", "user_agent")
       VALUES ($1, $2, $3, $4)`,
      [
        adminUserId,
        target.id,
        (reqInfo?.ipAddress || '').slice(0, 64) || null,
        (reqInfo?.userAgent || '').slice(0, 512) || null,
      ],
    );
    this.logger.log(`Admin ${adminUserId} impersonated user ${target.id} (support view-as)`);

    return {
      accessToken,
      expiresInMinutes: 30,
      user: {
        id: target.id,
        email: target.email,
        firstName: target.firstName,
        lastName: target.lastName,
        role: target.role,
      },
    };
  }

  /** List users for the support picker — includes role so admins can't be offered. */
  async searchUsers(query?: string, role?: string) {
    const qb = this.usersRepository.createQueryBuilder('u')
      .select(['u.id', 'u.email', 'u.firstName', 'u.lastName', 'u.phone', 'u.role', 'u.createdAt'])
      .orderBy('u.createdAt', 'DESC')
      .take(50);
    if (role) qb.andWhere('u.role = :role', { role });
    if (query) {
      qb.andWhere(
        '(LOWER(u.email) LIKE :q OR LOWER(u.firstName) LIKE :q OR LOWER(u.lastName) LIKE :q)',
        { q: `%${query.toLowerCase()}%` },
      );
    }
    return qb.getMany();
  }

  async getUsers(role?: string) {
    const where: any = {};
    if (role) where.role = role;
    return this.usersRepository.find({
      where,
      order: { createdAt: 'DESC' },
      select: ['id', 'email', 'firstName', 'lastName', 'phone', 'role', 'createdAt'],
    });
  }

  /** Update any user (role, name, phone). */
  async updateUser(id: string, body: { firstName?: string; lastName?: string; phone?: string; role?: string }) {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');

    Object.assign(user, body);
    const saved = await this.usersRepository.save(user);
    const { password: _, ...result } = saved;
    return result;
  }

  /** Delete a user. */
  async deleteUser(id: string) {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    await this.usersRepository.remove(user);
    return { success: true };
  }

  /** List all sales agents. */
  async getSalesAgents() {
    return this.usersRepository.find({
      where: { role: 'sales' },
      order: { createdAt: 'DESC' },
      select: ['id', 'email', 'firstName', 'lastName', 'phone', 'createdAt'],
    });
  }

  /** Create a sales agent user. */
  async createSalesAgent(body: { email: string; password: string; firstName?: string; lastName?: string; phone?: string }) {
    const existing = await this.usersRepository.findOne({ where: { email: body.email } });
    if (existing) throw new BadRequestException('Email already in use');

    const bcrypt = await import('bcrypt');
    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = this.usersRepository.create({
      email: body.email,
      password: passwordHash,
      firstName: body.firstName,
      lastName: body.lastName,
      phone: body.phone,
      role: 'sales',
      emailVerified: true,
    });
    const saved = await this.usersRepository.save(user);
    const { password: _, ...result } = saved;
    return result;
  }

  /** Assign a lead to a sales agent. */
  async assignLeadToSales(leadId: string, salesAgentId: string) {
    const lead = await this.leadsRepository.findOne({ where: { id: leadId } });
    if (!lead) throw new NotFoundException('Lead not found');
    const agent = await this.usersRepository.findOne({ where: { id: salesAgentId, role: 'sales' } });
    if (!agent) throw new NotFoundException('Sales agent not found');

    await this.leadsRepository.update(leadId, {
      salesAgentId,
      salesAgentAssignedAt: new Date(),
      status: 'new',
    });
    this.logger.log(`Lead ${leadId} assigned to sales agent ${salesAgentId}`);
    return this.leadsRepository.findOne({ where: { id: leadId } });
  }

  /**
   * CRM overview — single aggregate snapshot for the admin/staff CRM
   * dashboard (GET /admin/crm via AdminCrmController, SalesGuard: admin or
   * sales staff). One request instead of five: leads, assessments,
   * providers, close_flow revenue + close_flow orders.
   */
  async getCrmOverview() {
    const [leadStats, assessments, providers, closeFlow, users, matches] =
      await Promise.all([
        this.getLeadStats().catch(() => null),
        // "Assessments" = consumer quiz submissions — leads that carry a
        // TCPA consentTimestamp came through /leads/assessment.
        this.leadsRepository
          .count({ where: { consentTimestamp: Not(IsNull()) } })
          .catch(() => 0),
        this.getProviderBreakdown().catch(() => ({
          total: 0,
          byStatus: {},
          pending: 0,
          recent: [] as any[],
        })),
        this.getCloseFlowSummary().catch(() => ({
          orders: 0,
          revenueCents: 0,
          revenue: 0,
          byStatus: {},
          recentOrders: [] as any[],
        })),
        this.usersRepository.count().catch(() => 0),
        this.matchesRepository.count().catch(() => 0),
      ]);

    const recentLeads = await this.leadsRepository
      .find({ order: { createdAt: 'DESC' }, take: 10 })
      .catch(() => [] as Lead[]);

    return {
      leads: {
        ...(leadStats ?? { total: 0, byStatus: {}, conversionRate: 0 }),
        recent: recentLeads.map((l) => ({
          id: l.id,
          name: `${l.firstName} ${l.lastName}`.trim(),
          email: l.email,
          state: l.state,
          status: l.status,
          totalDebt: l.totalDebt ? Number(l.totalDebt) : null,
          qualityScore: l.qualityScore,
          mlTier: (l as any).mlTier,
          source: l.source,
          createdAt: l.createdAt,
        })),
      },
      assessments: {
        total: assessments,
        note: 'Assessment submissions are stored as leads (TCPA consent stamped).',
      },
      providers,
      closeFlow,
      users: { total: users },
      matches: { total: matches },
      generatedAt: new Date().toISOString(),
    };
  }

  /** Provider counts grouped by status + recent signups (password stripped). */
  private async getProviderBreakdown() {
    const providers = await this.providersRepository.find({
      order: { createdAt: 'DESC' },
    });
    const byStatus: Record<string, number> = {};
    for (const p of providers) {
      byStatus[p.status || 'unknown'] = (byStatus[p.status || 'unknown'] || 0) + 1;
    }
    return {
      total: providers.length,
      byStatus,
      pending: (byStatus['pending'] || 0) + (byStatus['pending_review'] || 0),
      recent: providers.slice(0, 10).map((p) => this.stripPassword(p)),
    };
  }

  /**
   * Close-flow summary — nurture_sequences rows flipped to 'paid' are the
   * revenue/orders; every other status is pipeline. amount_cents is stored
   * at checkout creation (and corrected from the Stripe session on paid).
   */
  private async getCloseFlowSummary() {
    const rows = await this.nurtureRepository
      .createQueryBuilder('n')
      .select('n.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(n.amount_cents), 0)', 'amount_cents')
      .groupBy('n.status')
      .getRawMany();

    const byStatus: Record<string, number> = {};
    let orders = 0;
    let revenueCents = 0;
    for (const r of rows) {
      byStatus[r.status] = parseInt(r.count, 10);
      if (r.status === 'paid') {
        orders = parseInt(r.count, 10);
        revenueCents = parseInt(r.amount_cents, 10) || 0;
      }
    }

    const recentOrders = await this.nurtureRepository.find({
      where: { status: 'paid' },
      order: { paidAt: 'DESC' },
      take: 10,
    });

    return {
      orders,
      revenueCents,
      revenue: revenueCents / 100,
      byStatus,
      recentOrders: recentOrders.map((n) => ({
        id: n.id,
        email: n.email,
        name: n.name,
        offer: n.offer,
        amount: (n.amountCents ?? 0) / 100,
        paidAt: n.paidAt,
      })),
    };
  }

  // --- helpers ---

  private calculateLeadPrice(lead: Partial<Lead>): number {
    const debt = Number(lead.totalDebt) || 0;
    if (debt >= 50000) return 300;
    if (debt >= 25000) return 200;
    if (debt >= 15000) return 150;
    if (debt >= 10000) return 100;
    return 75;
  }

  private async findProviderOrFail(id: string): Promise<Provider> {
    const provider = await this.providersRepository.findOne({ where: { id } });
    if (!provider) {
      throw new NotFoundException('Provider not found');
    }
    return provider;
  }

  private stripPassword({ password: _, ...rest }: Provider): SafeProvider {
    return rest;
  }

  /**
   * Reconcile hosted IDIQ enrollments against the affiliate conversion
   * report. Staff paste the report text (any format — CSV, spreadsheet
   * paste, plain list); every UUID in it is treated as a conversion subid
   * (subid = enrollment row id, set at hosted-start). Matching enrollments
   * still pending flip active with verifyMethod 'conversion-report'.
   */
  async reconcileCreditEnrollments(reportText: string) {
    const ids = Array.from(
      new Set(
        (reportText.match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g) || []).map(
          (x) => x.toLowerCase(),
        ),
      ),
    );
    if (!ids.length) {
      return { matched: 0, alreadyActive: 0, unmatched: [], note: 'no subids found in the pasted text' };
    }
    // Email matching — MFSN links carry no subid (verbatim-use contract),
    // so their member-list reconciliation keys on the member email instead.
    const emails = Array.from(
      new Set(
        (reportText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).map((x) =>
          x.toLowerCase(),
        ),
      ),
    );
    for (const email of emails) {
      const row = await this.creditEnrollments.findOne({ where: { memberEmail: email } });
      if (!row || row.status !== 'pending') continue;
      row.status = 'active';
      row.enrollmentState = {
        ...(row.enrollmentState ?? {}),
        step: 'completed',
        verifiedAt: new Date().toISOString(),
        verifyMethod: 'conversion-report-email',
        updatedAt: new Date().toISOString(),
      };
      await this.creditEnrollments.save(row);
      if (!ids.includes(row.id)) ids.push(row.id);
    }
    const matched: string[] = [];
    const alreadyActive: string[] = [];
    const unmatched: string[] = [];
    for (const id of ids) {
      const row = await this.creditEnrollments.findOne({ where: { id } });
      if (!row) {
        unmatched.push(id);
        continue;
      }
      if (row.status === 'active') {
        alreadyActive.push(id);
        continue;
      }
      if (row.status !== 'pending') {
        unmatched.push(id);
        continue;
      }
      row.status = 'active';
      row.enrollmentState = {
        ...(row.enrollmentState ?? {}),
        step: 'completed',
        verifiedAt: new Date().toISOString(),
        verifyMethod: 'conversion-report',
        updatedAt: new Date().toISOString(),
      };
      await this.creditEnrollments.save(row);
      matched.push(id);
    }
    return { matched: matched.length, alreadyActive: alreadyActive.length, unmatched, matchedIds: matched };
  }
}
