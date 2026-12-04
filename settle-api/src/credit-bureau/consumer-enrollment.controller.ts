import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreditBureauService } from './credit-bureau.service';
import {
  StartEnrollmentDto,
  SendEnrollmentLinkDto,
  EnrollmentStepDto,
} from './dto/start-enrollment.dto';
import { EnrollmentPaymentDto } from './dto/payment.dto';

/**
 * Consumer-facing credit-monitoring enrollment — the sibling of the
 * staff-only CreditBureauController. JWT-only: identity always comes from
 * the token, never the body. Card data is pass-through to the vendor and
 * is never logged or persisted here.
 */
@Controller('credit-enrollment')
@UseGuards(JwtAuthGuard)
export class ConsumerEnrollmentController {
  constructor(private creditBureau: CreditBureauService) {}

  /**
   * Public-to-members plan catalog (pricing is marketing info, not secret).
   * The vendor has no list endpoint — plan IDs are affiliate-account constants,
   * configurable via MFSN_PLAN_IDS (comma-separated; sandbox defaults).
   */
  @Get('plans')
  async getPlans() {
    const ids = (process.env.MFSN_PLAN_IDS || 'B01A0001,B02A0001')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const results = await Promise.allSettled(
      ids.map((id) => this.creditBureau.getPlanDetails(id)),
    );
    return results
      .filter((r) => r.status === 'fulfilled')
      .map((r, i) => {
        const body = (r as PromiseFulfilledResult<Record<string, unknown>>).value as Record<string, never>;
        // Vendor shape: { success, message, details: { status, details: { monthly: {...}, quarterly: {...} } } }
        const outer = (body.details ?? {}) as Record<string, never>;
        const terms = (outer.details ?? outer) as Record<string, Record<string, unknown> & { amount?: number; trial_days?: number; initial_amount?: number }>;
        const monthly = terms.monthly ?? {};
        const amount = monthly.amount ?? null;
        const trialDays = monthly.trial_days ?? 0;
        const initial = monthly.initial_amount ?? amount;
        const planId = ids[i];
        return {
          planId,
          name: trialDays > 0 ? 'Credit Monitoring — Trial Plan' : 'Credit Monitoring — 3-Bureau',
          price: amount,
          trial:
            trialDays > 0
              ? `$${initial} upfront, then $${amount}/month automatically after ${trialDays}-day trial`
              : null,
          terms: Object.fromEntries(
            Object.entries(terms).map(([k, v]) => [k, { amount: v.amount, discount: v.discount }]),
          ),
        };
      });
  }

  @Get('member-status')
  async memberStatus(@Req() req: { user: { email: string } }) {
    return this.creditBureau.checkMemberStatus(req.user.email);
  }

  @Post('start')
  async start(
    @Req() req: { user: { email: string; role: string } },
    @Body() dto: StartEnrollmentDto,
  ) {
    // Email identity is the account holder's — body email is overridden.
    return this.creditBureau.startEnrollment({ ...dto, email: req.user.email });
  }

  @Post('send-link')
  async sendLink(@Body() dto: SendEnrollmentLinkDto) {
    return this.creditBureau.sendEnrollmentLink(dto);
  }

  @Post('validate-link')
  async validateLink(@Body() dto: EnrollmentStepDto) {
    return this.creditBureau.validateEnrollmentLink(dto.correlationId, dto.product);
  }

  @Post('complete')
  async complete(@Body() dto: EnrollmentStepDto) {
    return this.creditBureau.completeEnrollment(dto.correlationId, dto.product);
  }

  @Post('payment')
  async payment(@Body() dto: EnrollmentPaymentDto) {
    return this.creditBureau.submitEnrollmentPayment(dto);
  }
}
