import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import Stripe from 'stripe';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';
import { SprintMailService } from './sprint-mail.service';
import type { SprintMailCheckoutBody, SprintMailStandaloneBody } from './sprint-mail.service';
import { SprintMailStripeService } from './sprint-mail-stripe.service';

@Controller('sprint-mail')
export class SprintMailController {
  constructor(
    private readonly sprintMail: SprintMailService,
    private readonly stripe: SprintMailStripeService,
  ) {}

  @RequiresVerifiedEmail()
  @Get('quote')
  @UseGuards(JwtAuthGuard)
  quote(
    @Req() req: Request & { user: any },
    @Query('roundId') roundId: string,
  ) {
    return this.sprintMail.quote(req.user.sub, roundId);
  }

  @RequiresVerifiedEmail()
  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  checkout(
    @Req() req: Request & { user: any },
    @Body() body: SprintMailCheckoutBody,
  ) {
    return this.sprintMail.checkout(req.user.sub, body);
  }

  @RequiresVerifiedEmail()
  @Post('standalone-quote')
  @UseGuards(JwtAuthGuard)
  standaloneQuote(
    @Req() req: Request & { user: any },
    @Body() body: SprintMailStandaloneBody,
  ) {
    return this.sprintMail.standaloneQuote(req.user.sub, body);
  }

  @RequiresVerifiedEmail()
  @Post('standalone-checkout')
  @UseGuards(JwtAuthGuard)
  standaloneCheckout(
    @Req() req: Request & { user: any },
    @Body() body: SprintMailStandaloneBody,
  ) {
    return this.sprintMail.standaloneCheckout(req.user.sub, body);
  }

  @Get('orders')
  @UseGuards(JwtAuthGuard)
  orders(@Req() req: Request & { user: any }) {
    return this.sprintMail.listOrders(req.user.sub);
  }

  @RequiresVerifiedEmail()
  @Post('orders/:id/retry-submission')
  @UseGuards(JwtAuthGuard)
  retrySubmission(
    @Req() req: Request & { user: any },
    @Param('id') orderId: string,
  ) {
    return this.sprintMail.retrySubmission(req.user.sub, orderId);
  }

  @Post('stripe-webhook')
  async stripeWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('stripe-signature') signature: string,
  ) {
    if (!signature)
      throw new BadRequestException('Missing stripe-signature header');
    const rawBody = req.rawBody as Buffer;
    if (!rawBody)
      throw new BadRequestException(
        'Raw body not available for signature verification',
      );

    const event = this.stripe.verifyWebhookSignature(rawBody, signature);
    if (
      event.type === 'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded'
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      const result = await this.sprintMail.handleStripeCheckout(session);
      return { received: true, ...result };
    }
    return { received: true, ignored: event.type };
  }

  @Post('lob-webhook')
  async lobWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('lob-signature') signature: string,
    @Headers('lob-signature-timestamp') timestamp: string,
  ) {
    const rawBody = req.rawBody as Buffer;
    if (!rawBody)
      throw new BadRequestException(
        'Raw body not available for signature verification',
      );
    this.sprintMail.verifyLobSignature(rawBody, signature, timestamp);
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException('Invalid Lob webhook JSON');
    }
    return this.sprintMail.handleLobEvent(payload);
  }
}
