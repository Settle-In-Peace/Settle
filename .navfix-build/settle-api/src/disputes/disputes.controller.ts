import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';
import { DisputesService } from './disputes.service';
import type {
  AnalyzeDisputesBody,
  ManualDisputeInput,
} from './disputes.service';
import { ConsumerIdentity } from './dispute-letters.service';
import {
  DisputeItemStatus,
  DisputeStrategy,
} from './entities/dispute-item.entity';

@Controller('disputes')
@UseGuards(JwtAuthGuard)
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Get('summary')
  summary(@Request() req) {
    return this.disputes.summary(req.user.sub);
  }

  @Get('items')
  listItems(@Request() req) {
    return this.disputes.listItems(req.user.sub);
  }

  @Post('items')
  createItem(@Request() req, @Body() body: ManualDisputeInput) {
    return this.disputes.createItem(req.user.sub, body);
  }

  @Patch('items/:id')
  updateItem(
    @Request() req,
    @Param('id') id: string,
    @Body()
    body: Partial<ManualDisputeInput> & {
      strategy?: DisputeStrategy;
      status?: DisputeItemStatus;
    },
  ) {
    return this.disputes.updateItem(req.user.sub, id, body);
  }

  @Delete('items/:id')
  deleteItem(@Request() req, @Param('id') id: string) {
    return this.disputes.deleteItem(req.user.sub, id);
  }

  @Post('items/:id/outcome')
  recordOutcome(
    @Request() req,
    @Param('id') id: string,
    @Body() body: { outcome: DisputeItemStatus; notes?: string },
  ) {
    return this.disputes.recordOutcome(
      req.user.sub,
      id,
      body.outcome,
      body.notes,
    );
  }

  @Post('analyze')
  analyze(@Request() req, @Body() body: AnalyzeDisputesBody) {
    return this.disputes.analyze(req.user.sub, body || {});
  }

  @Get('rounds')
  listRounds(@Request() req) {
    return this.disputes.listRounds(req.user.sub);
  }

  @Post('rounds')
  createRound(@Request() req) {
    return this.disputes.createRound(req.user.sub);
  }

  @Get('rounds/:id/packet')
  packet(@Request() req, @Param('id') id: string) {
    return this.disputes.getRoundPacket(req.user.sub, id);
  }

  @RequiresVerifiedEmail()
  @Patch('letters/:id')
  updateLetter(
    @Request() req,
    @Param('id') id: string,
    @Body() body: { body?: string },
  ) {
    return this.disputes.updateLetterBody(req.user.sub, id, body?.body || '');
  }

  @RequiresVerifiedEmail()
  @Post('rounds/:id/generate')
  generate(
    @Request() req,
    @Param('id') id: string,
    @Body() body: { consumer: ConsumerIdentity; itemIds?: string[] },
  ) {
    return this.disputes.generateRoundLetters(
      req.user.sub,
      id,
      body.consumer,
      body.itemIds,
    );
  }

  @Delete('rounds/:id')
  deleteRound(@Request() req, @Param('id') id: string) {
    return this.disputes.deleteRound(req.user.sub, id);
  }

  @Post('rounds/:id/mark-sent')
  markSent(
    @Request() req,
    @Param('id') id: string,
    @Body() body: { sentAt?: string },
  ) {
    return this.disputes.markRoundSent(req.user.sub, id, body?.sentAt);
  }
}
