import {
  Body,
  Controller,
  Get,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import {
  IsBoolean,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';
import { AcknowledgmentsService } from './acknowledgments.service';

class SignAcknowledgmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fullName: string;

  /** Each of the four statements requires its own separate affirmative
   *  click — the service rejects anything but literal true on each. */
  @IsBoolean()
  checkboxSelfService: boolean;

  @IsBoolean()
  checkboxNoGuarantee: boolean;

  @IsBoolean()
  checkboxOwnReview: boolean;

  @IsBoolean()
  checkboxFreeDisputeRight: boolean;
}

/** Real client IP — same extraction order used by esign and the nurture
 *  consent log. Captured server-side, never accepted from the body. */
function extractClientIp(req: ExpressRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : forwarded?.split(',')[0]?.trim();
  return ip || req.socket?.remoteAddress || req.ip || '';
}

/**
 * Consumer acknowledgment endpoints.
 *
 * GET  /acknowledgments/status — has the caller signed the current text
 *                                version? Includes the canonical text so
 *                                clients render server truth.
 * POST /acknowledgments/sign   — record the immutable e-sign audit row.
 *
 * There is deliberately no update or delete route: acknowledgment rows are
 * immutable compliance records.
 */
@Controller('acknowledgments')
@UseGuards(JwtAuthGuard)
export class AcknowledgmentsController {
  constructor(private readonly acknowledgments: AcknowledgmentsService) {}

  @Get('status')
  status(@Request() req: { user: { sub: string } }) {
    return this.acknowledgments.status(req.user.sub);
  }

  @RequiresVerifiedEmail()
  @Post('sign')
  sign(
    @Request() req: ExpressRequest & { user: { sub: string } },
    @Body() dto: SignAcknowledgmentDto,
  ) {
    return this.acknowledgments.sign(req.user.sub, dto, {
      ip: extractClientIp(req),
      userAgent: req.headers['user-agent'],
    });
  }
}
