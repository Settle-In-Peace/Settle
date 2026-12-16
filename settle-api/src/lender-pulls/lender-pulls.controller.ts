import { Body, Controller, Get, HttpException, NotFoundException, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { User } from '../entities/user.entity';
import { DisputeProService } from '../dispute-pro/dispute-pro.service';
import { Throttle } from '@nestjs/throttler';
import { LenderPullsService } from './lender-pulls.service';
import { lenderByKey, normalizeLender } from './lender-normalizer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

/**
 * Public bureau-pull lookup — the SEO surface. No auth on lookup/directory
 * (they are pure aggregate statistics, no consumer data), throttled against
 * scraping. Personalized endpoints are auth-gated.
 */
@Controller('lender-pulls')
export class LenderPullsController {
  constructor(
    private readonly pulls: LenderPullsService,
    private readonly disputePro: DisputeProService,
    @InjectRepository(ReportImport)
    private readonly importsRepo: Repository<ReportImport>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
  ) {}

  /**
   * Self-reported bureau freeze state. Drives freeze-aware matching: a lender
   * observed pulling a frozen bureau is an automatic denial until thawed.
   */
  @Put('freeze-preferences')
  @UseGuards(JwtAuthGuard)
  async setFreezePreferences(
    @Req() req: Request & { user: { sub: string } },
    @Body() body: { equifax?: boolean; experian?: boolean; transunion?: boolean },
  ) {
    const user = await this.usersRepo.findOne({ where: { id: req.user.sub } });
    if (!user) throw new NotFoundException('user not found');
    const current = user.bureauFreezes || {};
    for (const b of ['equifax', 'experian', 'transunion'] as const) {
      if (typeof body?.[b] === 'boolean') current[b] = body[b];
    }
    user.bureauFreezes = current;
    await this.usersRepo.save(user);
    return { bureauFreezes: current };
  }

  /**
   * Personalized lender matching — Dispute Pro. Uses the consumer's own
   * imported report: ranks their three bureau files, then lists lenders
   * observed to pull their strongest bureau in their state.
   */
  @Get('personalized')
  @UseGuards(JwtAuthGuard)
  async personalized(@Req() req: Request & { user: { sub: string } }) {
    const userId = req.user.sub;
    if (!(await this.disputePro.entitled(userId))) {
      throw new HttpException(
        {
          message:
            'Personalized lender matching is part of Dispute Pro — a flat monthly software subscription. The public Credit Pulls Database stays free.',
          upgradeRequired: true,
        },
        402,
      );
    }
    const imports = await this.importsRepo.find({ where: { userId }, order: { createdAt: 'DESC' }, take: 2 });
    const latest = imports[0];
    if (!latest?.bureauData) {
      throw new HttpException(
        { message: 'Import a credit report first — personalized matching reads your per-bureau scores and account mix from it.', needsImport: true },
        400,
      );
    }
    const addresses = (latest.bureauData as { personalInfo?: { addresses?: { state?: string | null; current?: boolean | null }[] } }).personalInfo?.addresses || [];
    const state = (addresses.find((a) => a.current && a.state) || addresses.find((a) => a.state))?.state?.trim().toUpperCase() || undefined;
    const previous = imports[1]?.bureauData ? (imports[1].bureauData as Record<string, unknown>) : null;
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const result = await this.pulls.personalized(latest.bureauData as Record<string, unknown>, state, previous, imports[1]?.createdAt || null);
    const freezes = (user?.bureauFreezes || {}) as Record<string, boolean>;
    const frozen = (bureau: string) => !!freezes[bureau];
    return {
      ...result,
      bureauFreezes: freezes,
      matches: result.matches.map((m) => ({ ...m, pullsFrozenBureau: frozen(m.primary) })),
      avoid: result.avoid.map((m) => ({ ...m, pullsFrozenBureau: frozen(m.primary) })),
      strongestFrozen: result.strongest ? frozen(result.strongest) : false,
    };
  }

  @Get('lookup')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async lookup(@Query('lender') lender: string, @Query('state') state?: string) {
    if (!lender?.trim()) throw new NotFoundException('lender query is required');
    // Accept either a canonical key or a raw name the user typed.
    const canonical = lenderByKey(lender.trim().toLowerCase()) || normalizeLender(lender);
    const key = canonical?.key || lender.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const agg = await this.pulls.aggregate(key, state);
    if (!agg.pulls.length) throw new NotFoundException('no pull data for this lender yet');
    return {
      ...agg,
      lenderName: canonical?.displayName || lender.trim(),
      lenderType: canonical?.type || null,
      disclaimer:
        'Community-sourced estimate based on observed credit-report inquiries. Lender behavior varies by product, state, and over time — no single outcome is guaranteed. Verify with the lender before applying if the bureau pulled matters to you.',
    };
  }

  @Get('directory')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  directory() {
    return this.pulls.directory();
  }

  @Get('coverage')
  @UseGuards(JwtAuthGuard)
  coverage() {
    return this.pulls.coverage();
  }
}
