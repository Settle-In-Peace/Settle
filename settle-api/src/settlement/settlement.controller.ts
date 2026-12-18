import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';
import { SettlementService } from './settlement.service';
import type { GenerateLetterBody } from './settlement.service';
import { SettlementNegotiationStatus } from '../entities/settlement-negotiation.entity';
import { SettlementEventKind } from '../entities/settlement-event.entity';

/**
 * Consumer-directed settlement toolkit. The consumer is always the actor:
 * they draft their own offer letters in their own name, mail them themselves
 * (or pay Sprint Mail purely for print-and-mail), and track their own
 * negotiation. Nothing here contacts creditors or negotiates on anyone's
 * behalf — and nothing is ever contingent on settlement outcomes.
 */
@Controller('settlement')
@UseGuards(JwtAuthGuard)
export class SettlementController {
  constructor(private readonly settlement: SettlementService) {}

  // ---- letters ----

  @RequiresVerifiedEmail()
  @Post('letters')
  generateLetter(@Request() req, @Body() body: GenerateLetterBody) {
    return this.settlement.generateLetter(req.user.sub, body);
  }

  @Get('letters')
  listLetters(@Request() req, @Query('debtId') debtId?: string) {
    return this.settlement.listLetters(req.user.sub, debtId);
  }

  @Get('letters/:id')
  getLetter(@Request() req, @Param('id') id: string) {
    return this.settlement.getLetter(req.user.sub, id);
  }

  @RequiresVerifiedEmail()
  @Patch('letters/:id')
  updateLetter(@Request() req, @Param('id') id: string, @Body() body: { body?: string }) {
    return this.settlement.updateLetterBody(req.user.sub, id, body?.body || '');
  }

  @Delete('letters/:id')
  deleteLetter(@Request() req, @Param('id') id: string) {
    return this.settlement.deleteLetter(req.user.sub, id);
  }

  // ---- negotiation tracker ----

  @Get('negotiations')
  listNegotiations(@Request() req) {
    return this.settlement.listNegotiations(req.user.sub);
  }

  @Get('negotiations/:debtId')
  getNegotiation(@Request() req, @Param('debtId') debtId: string) {
    return this.settlement.getNegotiation(req.user.sub, debtId);
  }

  @Put('negotiations/:debtId')
  updateNegotiationStatus(
    @Request() req,
    @Param('debtId') debtId: string,
    @Body() body: { status: SettlementNegotiationStatus },
  ) {
    return this.settlement.updateNegotiationStatus(req.user.sub, debtId, body?.status);
  }

  @Post('negotiations/:debtId/events')
  addEvent(
    @Request() req,
    @Param('debtId') debtId: string,
    @Body() body: {
      kind: SettlementEventKind;
      amount?: number | null;
      percent?: number | null;
      channel?: string | null;
      notes?: string | null;
      eventDate?: string | null;
    },
  ) {
    return this.settlement.addEvent(req.user.sub, debtId, body);
  }

  @Patch('events/:id')
  updateEvent(@Request() req, @Param('id') id: string, @Body() body: any) {
    return this.settlement.updateEvent(req.user.sub, id, body || {});
  }

  @Delete('events/:id')
  deleteEvent(@Request() req, @Param('id') id: string) {
    return this.settlement.deleteEvent(req.user.sub, id);
  }
}
