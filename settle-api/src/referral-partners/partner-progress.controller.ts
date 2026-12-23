import { Controller, ForbiddenException, Get, Query, Request, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReferralPartnersService } from './referral-partners.service';
import { PartnerSubscription } from './entities/partner-subscription.entity';

/**
 * Partner-facing boomerang pipeline API. Every row is consent-gated and
 * milestone-only by construction; no report/score/balance/item detail routes
 * exist on this controller.
 *
 * Visibility is a flat-rate software subscription (never per-referral — CROA/
 * TSR posture). Progress endpoints are gated behind an active subscription.
 */
@Controller('partners')
@UseGuards(JwtAuthGuard)
export class PartnerProgressController {
  constructor(
    private readonly service: ReferralPartnersService,
    @InjectRepository(PartnerSubscription)
    private readonly partnerSubRepo: Repository<PartnerSubscription>,
  ) {}

  private async requireActiveSubscription(userId: string): Promise<void> {
    const sub = await this.partnerSubRepo.findOne({ where: { userId } });
    if (!sub || !['active', 'trialing'].includes(sub.status)) {
      // Distinct, machine-readable error so the web dashboard can render the
      // paywall instead of a generic failure.
      throw new ForbiddenException('partner_subscription_required');
    }
  }

  @Get('me/referrals')
  async referrals(@Request() req) {
    await this.requireActiveSubscription(req.user.sub);
    return this.service.listPartnerReferrals(req.user.sub);
  }

  @Get('me/alerts')
  async alerts(@Request() req, @Query('days') days?: string) {
    await this.requireActiveSubscription(req.user.sub);
    return this.service.partnerAlerts(req.user.sub, Number(days || 30));
  }

  @Get('me/stats')
  async stats(@Request() req) {
    await this.requireActiveSubscription(req.user.sub);
    return this.service.partnerStats(req.user.sub);
  }
}
