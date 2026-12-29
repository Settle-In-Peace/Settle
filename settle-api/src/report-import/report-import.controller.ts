import { Controller, ParseUUIDPipe, Get, Post, Body, Param, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReportImportService } from './report-import.service';
import { ParseReportDto, ConfirmImportDto } from './dto/report-import.dto';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';
import { CreditToolsEntitlementGuard } from '../dispute-pro/credit-tools-entitlement.guard';

/**
 * Self-service credit-report import. The PDF text extraction happens
 * client-side (pdf.js in the browser); the API receives plain text only —
 * the report file itself never touches our servers.
 */
@Controller('report-import')
@UseGuards(JwtAuthGuard)
export class ReportImportController {
  constructor(private readonly service: ReportImportService) {}

  @RequiresVerifiedEmail()
  @Post('parse')
  parse(@Request() req, @Body() dto: ParseReportDto) {
    return this.service.parse(req.user.sub, dto.text, dto.bureauHint);
  }

  /** IMPORTANT: static routes before ':id' shapes — Nest matches in declaration order. */
  @UseGuards(CreditToolsEntitlementGuard)
  @Get('diff')
  diff(@Request() req) {
    return this.service.diffLatest(req.user.sub);
  }

  @Get()
  list(@Request() req) {
    return this.service.list(req.user.sub);
  }

  @Get(':id')
  getOne(@Request() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getOne(req.user.sub, id);
  }

  @RequiresVerifiedEmail()
  @UseGuards(CreditToolsEntitlementGuard)
  @Post(':id/confirm')
  confirm(@Request() req, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConfirmImportDto) {
    return this.service.confirm(req.user.sub, id, dto.tradelines);
  }
}
