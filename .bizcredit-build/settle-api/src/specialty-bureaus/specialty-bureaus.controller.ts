import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';
import { SpecialtyBureausService } from './specialty-bureaus.service';

class StatusDto {
  @IsOptional()
  @IsBoolean()
  frozen?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  disclosureRequested?: boolean;

  @IsOptional()
  @IsBoolean()
  disclosureReceived?: boolean;

  @IsOptional()
  @IsBoolean()
  disputeSent?: boolean;
}

class DisputeItemDto {
  @IsString()
  @MaxLength(300)
  description: string;

  @IsString()
  @MaxLength(300)
  reason: string;
}

class LetterDto {
  @IsString()
  @MaxLength(120)
  fullName: string;

  @IsString()
  @MaxLength(200)
  street: string;

  @IsString()
  @MaxLength(120)
  cityStateZip: string;

  @IsOptional()
  @IsString()
  @MaxLength(4)
  ssnLast4?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  dob?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DisputeItemDto)
  items?: DisputeItemDto[];
}

@Controller('specialty-bureaus')
@UseGuards(JwtAuthGuard)
export class SpecialtyBureausController {
  constructor(private readonly specialty: SpecialtyBureausService) {}

  @Get('catalog')
  catalog(@Request() req: any) {
    return this.specialty.catalog(req.user.sub);
  }

  @Put(':bureau/status')
  status(@Request() req: any, @Param('bureau') bureau: string, @Body() body: StatusDto) {
    return this.specialty.updateStatus(req.user.sub, bureau, body);
  }

  @RequiresVerifiedEmail()
  @Post(':bureau/dispute-letter')
  disputeLetter(@Request() req: any, @Param('bureau') bureau: string, @Body() body: LetterDto) {
    if (!body.items?.length) {
      return { error: 'At least one disputed item is required' };
    }
    return this.specialty.buildDisputeLetter(bureau, body, body.items);
  }

  @RequiresVerifiedEmail()
  @Post(':bureau/disclosure-letter')
  disclosureLetter(@Request() req: any, @Param('bureau') bureau: string, @Body() body: LetterDto) {
    return this.specialty.buildDisclosureLetter(bureau, body);
  }
}
