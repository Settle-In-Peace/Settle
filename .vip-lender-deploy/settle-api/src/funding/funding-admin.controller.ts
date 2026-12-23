import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../admin/admin.guard';
import { FundingService } from './funding.service';
import {
  LenderAdminDto,
  UpdateFundingApplicationDto,
  UpdateLenderAdminDto,
  VipFlagDto,
} from './dto/lender-admin.dto';

@Controller('admin/funding')
@UseGuards(JwtAuthGuard, AdminGuard)
export class FundingAdminController {
  constructor(private readonly funding: FundingService) {}

  @Get('lenders')
  lenders() {
    return this.funding.listLenders();
  }

  @Post('lenders')
  createLender(@Body() dto: LenderAdminDto) {
    return this.funding.createLender(dto);
  }

  @Patch('lenders/:id')
  updateLender(@Param('id') id: string, @Body() dto: UpdateLenderAdminDto) {
    return this.funding.updateLender(id, dto);
  }

  /** Catalog rows are never hard-deleted in phase 1; DELETE deactivates so
   * attribution/application history remains intact. */
  @Delete('lenders/:id')
  deleteLender(@Param('id') id: string) {
    return this.funding.deleteLender(id);
  }

  @Get('users')
  users(@Query('query') query?: string) {
    return this.funding.searchUsers(query);
  }

  @Patch('users/:id/vip')
  setVip(@Param('id') id: string, @Body() dto: VipFlagDto) {
    return this.funding.setVip(id, dto.vip);
  }

  @Get('applications')
  applications() {
    return this.funding.listApplications();
  }

  @Patch('applications/:id')
  updateApplication(@Param('id') id: string, @Body() dto: UpdateFundingApplicationDto) {
    return this.funding.updateApplication(id, dto.status, dto.adminNotes);
  }
}
