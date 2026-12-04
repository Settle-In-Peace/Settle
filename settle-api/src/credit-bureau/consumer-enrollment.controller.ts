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

  /** Public-to-members plan catalog (pricing is marketing info, not secret). */
  @Get('plans')
  async getPlans() {
    const plans = await this.creditBureau.getPlanDetails();
    const list = Array.isArray(plans) ? plans : [plans];
    return list.filter(Boolean).map((p: Record<string, unknown>) => ({
      planId: p.planId ?? p.plan_id ?? p.id,
      name: p.name ?? p.planName ?? p.plan_name,
      price: p.price ?? p.amount ?? p.monthlyPrice,
      trial: p.trial ?? p.trialTerms ?? p.trial_terms,
      raw: undefined,
    }));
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
