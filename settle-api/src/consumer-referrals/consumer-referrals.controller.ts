import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsUUID } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConsumerReferralsService } from './consumer-referrals.service';

class AttachConsumerReferralDto {
  @IsOptional()
  @IsUUID()
  clickId?: string;
}

@Controller('referrals')
export class ConsumerReferralsController {
  constructor(private readonly service: ConsumerReferralsService) {}

  /** Member-facing personal referral link and conversion counts. */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Request() req) {
    return this.service.getMine(req.user.sub);
  }

  /** Public click beacon for settleinpeace.com/?ref=CODE links. */
  @Post('track/:code/click')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  click(@Param('code') code: string) {
    return this.service.trackClick(code);
  }

  /** Authenticated fallback attach when registration-time attribution was missed. */
  @Post('attach/:code')
  @UseGuards(JwtAuthGuard)
  attach(@Request() req, @Param('code') code: string, @Body() dto: AttachConsumerReferralDto) {
    return this.service.attachReferredUser(code, req.user.sub, dto.clickId);
  }
}
