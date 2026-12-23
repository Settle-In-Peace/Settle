import { Controller, Get, Post, Patch, Body, Param, UseGuards, Request } from '@nestjs/common';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsEmail,
  IsUUID,
  MaxLength,
  Matches,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { ReferralPartnersService } from './referral-partners.service';
import { PartnerVertical } from './entities/referral-partner.entity';

class PartnerSignupDto {
  @IsString()
  @MaxLength(160)
  businessName!: string;

  @IsEnum(PartnerVertical)
  vertical!: PartnerVertical;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  state?: string;

  /** Optional sales-rep attribution code for flat-rate partner SaaS sales. */
  @IsOptional()
  @IsString()
  @MaxLength(24)
  recruitingRepCode?: string;
}

class CreateSalesRepDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MaxLength(24)
  @Matches(/^[A-Za-z0-9-]{3,24}$/)
  repCode!: string;

  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsUUID()
  userId?: string;
}

class AttachDto {
  @IsBoolean()
  consentToShare!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  firstName?: string;
}

class SharingDto {
  @IsBoolean()
  consentToShare!: boolean;
}

@Controller('referral-partners')
export class ReferralPartnersController {
  constructor(private readonly service: ReferralPartnersService) {}

  /** Public — validate a code for the /r/:code landing page. */
  @Get('track/:code')
  track(@Param('code') code: string) {
    return this.service.trackCode(code);
  }

  /** Authenticated consumer — attach themselves after registering via a link. */
  @Post('track/:code/attach')
  @UseGuards(JwtAuthGuard)
  attach(@Request() req, @Param('code') code: string, @Body() dto: AttachDto) {
    return this.service.attachConsumer(code, req.user.sub, {
      firstName: dto.firstName,
      consentToShare: dto.consentToShare,
    });
  }

  @Post('signup')
  @UseGuards(JwtAuthGuard)
  signup(@Request() req, @Body() dto: PartnerSignupDto) {
    return this.service.signupPartner(req.user.sub, dto);
  }

  /** Rep self-service: recruited partners + commission-attribution ledger. */
  @Get('rep/me')
  @UseGuards(JwtAuthGuard)
  repMe(@Request() req) {
    return this.service.getRepSelfService(req.user.email);
  }

  /** Admin: create a sales rep attribution code. */
  @Post('admin/reps')
  @UseGuards(JwtAuthGuard, AdminGuard)
  createRep(@Body() dto: CreateSalesRepDto) {
    return this.service.adminCreateRep(dto);
  }

  /** Admin: list sales reps and recruited-partner counts. */
  @Get('admin/reps')
  @UseGuards(JwtAuthGuard, AdminGuard)
  listReps() {
    return this.service.adminListReps();
  }

  /** Admin: aggregate referral-program snapshot. */
  @Get('admin/overview')
  @UseGuards(JwtAuthGuard, AdminGuard)
  adminOverview() {
    return this.service.adminOverview();
  }

  /** Admin: list every partner with referral counts. */
  @Get('admin/partners')
  @UseGuards(JwtAuthGuard, AdminGuard)
  adminPartners() {
    return this.service.adminListPartners();
  }

  /** Admin: commission ledger joined with rep and partner context. */
  @Get('admin/commissions')
  @UseGuards(JwtAuthGuard, AdminGuard)
  adminCommissions() {
    return this.service.adminListCommissions();
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Request() req) {
    return this.service.getMyPartner(req.user.sub);
  }

  @Get('me/dashboard')
  @UseGuards(JwtAuthGuard)
  dashboard(@Request() req) {
    return this.service.dashboard(req.user.sub);
  }

  /** Consumer settings — list referral-sharing consent state. */
  @Get('my-sharing')
  @UseGuards(JwtAuthGuard)
  mySharing(@Request() req) {
    return this.service.listConsumerSharing(req.user.sub);
  }

  /** Consumer settings — grant or revoke progress sharing with one referrer. */
  @Patch('my-sharing/:referralId')
  @UseGuards(JwtAuthGuard)
  setMySharing(@Request() req, @Param('referralId') referralId: string, @Body() dto: SharingDto) {
    return this.service.setConsumerSharing(req.user.sub, referralId, dto.consentToShare);
  }
}
