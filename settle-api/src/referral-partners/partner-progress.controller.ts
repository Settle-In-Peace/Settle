import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReferralPartnersService } from './referral-partners.service';

/**
 * Partner-facing boomerang pipeline API. Every row is consent-gated and
 * milestone-only by construction; no report/score/balance/item detail routes
 * exist on this controller.
 */
@Controller('partners')
@UseGuards(JwtAuthGuard)
export class PartnerProgressController {
  constructor(private readonly service: ReferralPartnersService) {}

  @Get('me/referrals')
  referrals(@Request() req) {
    return this.service.listPartnerReferrals(req.user.sub);
  }

  @Get('me/alerts')
  alerts(@Request() req, @Query('days') days?: string) {
    return this.service.partnerAlerts(req.user.sub, Number(days || 30));
  }

  @Get('me/stats')
  stats(@Request() req) {
    return this.service.partnerStats(req.user.sub);
  }
}
