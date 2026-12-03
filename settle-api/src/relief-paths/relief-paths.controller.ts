import { Controller, Get, Post, Body, Param, UseGuards, Request, NotFoundException } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RELIEF_PATHS } from './relief-paths.content';
import { LettersService, LetterType } from './letters.service';

@Controller('relief-paths')
export class ReliefPathsController {
  constructor(private letters: LettersService) {}

  /** Public educational catalog — no auth, no PII. */
  @Get()
  getCatalog() {
    return RELIEF_PATHS.map(({ actions, ...rest }) => ({ ...rest, actions }));
  }

  @Get(':key')
  getPath(@Param('key') key: string) {
    const path = RELIEF_PATHS.find((p) => p.key === key);
    if (!path) throw new NotFoundException('unknown relief path');
    return path;
  }

  /**
   * Generate a personalized letter. Authenticated — letters carry PII.
   * Body: { type, senderName, senderAddress, senderCityStateZip, creditorName, collectorName?, accountRef?, amountReferenced? }
   * We intentionally do NOT store generated letters — no new PII at rest.
   */
  @Post('letters')
  @UseGuards(JwtAuthGuard)
  generateLetter(@Request() _req, @Body() body: { type: LetterType } & Record<string, string>) {
    const { type, ...input } = body;
    return this.letters.generate(type, input as never);
  }
}
