import { Controller, Get, NotFoundException, Query, UseGuards } from '@nestjs/common';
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
  constructor(private readonly pulls: LenderPullsService) {}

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
