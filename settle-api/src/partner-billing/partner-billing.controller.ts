import { Controller, Get, Post, Request, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StripeService } from '../stripe/stripe.service';
import { PartnerSubscription } from '../referral-partners/entities/partner-subscription.entity';

/**
 * Partner visibility subscription billing — flat monthly software access,
 * never per-referral (CROA/TSR posture). Lives outside ReferralPartnersModule
 * because that module sits upstream of AuthModule and importing StripeModule
 * there creates a module cycle; this module is only referenced by AppModule.
 */
@Controller('partners')
@UseGuards(JwtAuthGuard)
export class PartnerBillingController {
  constructor(
    private readonly stripeService: StripeService,
    @InjectRepository(PartnerSubscription)
    private readonly partnerSubRepo: Repository<PartnerSubscription>,
  ) {}

  @Get('me/subscription')
  async subscription(@Request() req) {
    const sub = await this.partnerSubRepo.findOne({ where: { userId: req.user.sub } });
    return {
      status: sub?.status || 'none',
      active: !!sub && ['active', 'trialing'].includes(sub.status),
      currentPeriodEnd: sub?.currentPeriodEnd || null,
    };
  }

  @Post('me/subscribe')
  async subscribe(@Request() req) {
    const session = await this.stripeService.createPartnerSubscriptionCheckoutSession(req.user);
    return { checkoutUrl: session.url };
  }
}
