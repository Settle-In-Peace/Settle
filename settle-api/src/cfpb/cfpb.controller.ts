import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CfpbService } from './cfpb.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('cfpb')
export class CfpbController {
  constructor(private readonly cfpb: CfpbService) {}

  /** Public connectivity probe — verifies the upstream link end to end. */
  @Get('status')
  status() {
    return this.cfpb.status();
  }

  /** Complaint-history statistics for a furnisher — feeds dispute evidence. */
  @Get('company-stats')
  @UseGuards(JwtAuthGuard)
  companyStats(@Query('company') company: string) {
    return this.cfpb.companyStats(company || '');
  }
}
