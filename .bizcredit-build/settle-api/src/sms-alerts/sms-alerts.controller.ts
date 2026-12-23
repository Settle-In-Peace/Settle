import { Body, Controller, Get, Post, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';
import { SmsAlertsService } from './sms-alerts.service';

@Controller('sms-alerts')
@UseGuards(JwtAuthGuard)
export class SmsAlertsController {
  constructor(private readonly smsAlerts: SmsAlertsService) {}

  @Get('status')
  status(@Request() req) {
    return this.smsAlerts.getStatus(req.user.sub);
  }

  /**
   * Body: { phone: string, consent: true }. The unchecked checkbox on the web
   * signup must be affirmatively checked before this endpoint is called.
   */
  @RequiresVerifiedEmail()
  @Post('checkout')
  checkout(@Request() req, @Body() body: { phone?: string; consent?: boolean }) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip = Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.ip;
    return this.smsAlerts.createCheckout(req.user.sub, body || {}, ip);
  }

  /** Stops the alert service. Billing cancellation is handled in the Stripe portal. */
  @Post('disable')
  disable(@Request() req) {
    return this.smsAlerts.disable(req.user.sub);
  }

  /** Re-consent and resume an existing paid subscription without duplicate checkout. */
  @RequiresVerifiedEmail()
  @Post('resume')
  resume(@Request() req, @Body() body: { consent?: boolean }) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip = Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.ip;
    return this.smsAlerts.resume(req.user.sub, body || {}, ip);
  }
}
