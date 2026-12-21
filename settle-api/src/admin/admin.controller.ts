import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { AdjustProviderCreditsDto } from './dto/adjust-provider-credits.dto';
import { ManualAssignLeadDto } from './dto/manual-assign-lead.dto';
import { RejectProviderDto } from './dto/reject-provider.dto';
import { CreateSalesAgentDto } from './dto/create-sales-agent.dto';
import { AssignToSalesDto } from './dto/assign-to-sales.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';

@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private adminService: AdminService) {}

  /**
   * Reconcile hosted credit-monitoring enrollments against the IDIQ
   * affiliate conversion report. Body: { text } — any paste containing
   * conversion subids; matching pending enrollments flip active.
   */
  @Post('credit-enrollments/reconcile')
  async reconcileCreditEnrollments(@Body() body: { text?: string }) {
    return this.adminService.reconcileCreditEnrollments(body?.text ?? '');
  }

  /** List all providers (all statuses). */
  @Get('providers')
  async getAllProviders() {
    return this.adminService.getAllProviders();
  }

  /** List providers awaiting approval. */
  @Get('providers/pending')
  async getPendingProviders() {
    return this.adminService.getPendingProviders();
  }

  /** Approve a provider — sets status to 'active' and sends approval email. */
  @Post('providers/:id/approve')
  async approveProvider(@Param('id') id: string) {
    return this.adminService.approveProvider(id);
  }

  /** Reject a provider — sets status to 'rejected' and sends rejection email. */
  @Post('providers/:id/reject')
  async rejectProvider(@Param('id') id: string, @Body() body: RejectProviderDto) {
    return this.adminService.rejectProvider(id, body.reason);
  }

  /** Suspend a provider — sets status to 'suspended'. */
  @Post('providers/:id/suspend')
  async suspendProvider(@Param('id') id: string) {
    return this.adminService.suspendProvider(id);
  }

  /** Adjust a provider's credit balance (body: { amount, reason }). */
  @Post('providers/:id/adjust-credits')
  async adjustProviderCredits(
    @Param('id') id: string,
    @Body() body: AdjustProviderCreditsDto,
  ) {
    return this.adminService.adjustProviderCredits(id, body.amount, body.reason);
  }

  /** List all leads with pagination (query params: page, limit, status). */
  @Get('leads')
  async getAllLeads(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    const p = page ? parseInt(page, 10) : 1;
    const l = limit ? parseInt(limit, 10) : 20;
    return this.adminService.getAllLeads(p, l, status);
  }

  /** Lead statistics (total, by status, by quality score range, conversion rate). */
  @Get('leads/stats')
  async getLeadStats() {
    return this.adminService.getLeadStats();
  }

  /** Manually assign a lead to a provider (body: { providerId, price? }). */
  @Post('leads/:id/manual-assign')
  async manualAssignLead(
    @Param('id') id: string,
    @Body() body: ManualAssignLeadDto,
  ) {
    return this.adminService.manualAssignLead(id, body.providerId, body.price);
  }

  /** View all matches with pagination. */
  @Get('matches')
  async getAllMatches(@Query('page') page?: string, @Query('limit') limit?: string) {
    const p = page ? parseInt(page, 10) : 1;
    const l = limit ? parseInt(limit, 10) : 20;
    return this.adminService.getAllMatches(p, l);
  }

  /** List sales agents. */
  @Get('sales-agents')
  async getSalesAgents() {
    return this.adminService.getSalesAgents();
  }

  /** Create a sales agent. */
  @Post('sales-agents')
  async createSalesAgent(@Body() body: CreateSalesAgentDto) {
    return this.adminService.createSalesAgent(body);
  }

  /** List users by role. */
  @Get('users')
  async getUsers(@Query('role') role?: string) {
    return this.adminService.getUsers(role);
  }

  /** Search users for the support picker (email/name substring, max 50). */
  @Get('users/search')
  async searchUsers(@Query('q') q?: string, @Query('role') role?: string) {
    return this.adminService.searchUsers(q, role);
  }

  /**
   * Mint a 30-minute support-impersonation token — the admin sees the
   * account exactly as the user does. Audit-logged; amr is ['impersonation']
   * so MFA-gated credit-data surfaces stay closed. Admin accounts refused.
   */
  @Post('users/:id/impersonate')
  async impersonateUser(@Param('id') id: string, @Req() req: any) {
    return this.adminService.impersonateUser(req.user.sub || req.user.id, id, {
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });
  }

  /** Create a user (admin, sales, provider, customer). */
  @Post('users')
  async createUser(@Body() body: CreateAdminUserDto) {
    return this.adminService.createSalesAgent({
      ...body,
      role: body.role || 'sales',
    } as any);
  }

  /** Update a user's role, name, or phone. */
  @Patch('users/:id')
  async updateUser(@Param('id') id: string, @Body() body: UpdateUserDto) {
    return this.adminService.updateUser(id, body);
  }

  /** Delete a user. */
  @Delete('users/:id')
  async deleteUser(@Param('id') id: string) {
    return this.adminService.deleteUser(id);
  }

  /** Assign a lead to a sales agent. */
  @Post('leads/:id/assign-to-sales')
  async assignLeadToSales(
    @Param('id') id: string,
    @Body() body: AssignToSalesDto,
  ) {
    return this.adminService.assignLeadToSales(id, body.salesAgentId);
  }
}
