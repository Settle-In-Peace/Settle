import { Controller, Post, Body, UseGuards, Request, BadRequestException } from '@nestjs/common';
import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IdiqPullService } from './idiq-pull.service';
import { ReportImportService } from '../report-import/report-import.service';

class ConnectPullDto {
  @IsString() @IsNotEmpty() @MaxLength(120)
  username: string;

  @IsString() @IsNotEmpty() @MaxLength(120)
  password: string;

  @IsBoolean()
  consent: boolean;
}

/**
 * Seamless in-dashboard report pull. The member supplies their own
 * IdentityIQ consumer credentials with explicit consent; we use them once,
 * in memory, to pull their report text and feed the standard parse
 * pipeline. The password is never stored or logged — see IdiqPullService.
 */
@Controller('report-pull')
@UseGuards(JwtAuthGuard)
export class ReportPullController {
  constructor(
    private readonly pull: IdiqPullService,
    private readonly imports: ReportImportService,
  ) {}

  @Post('connect')
  async connect(@Request() req, @Body() dto: ConnectPullDto) {
    if (!dto.consent) {
      throw new BadRequestException('Consent is required — you must authorize the one-time access.');
    }
    const { text } = await this.pull.pullReportText(dto.username, dto.password);
    // Drop credentials immediately — nothing below this line may reference them.
    const parsed = await this.imports.parse(req.user.sub, text, 'merged');
    return { ...parsed, source: 'idiq-pull' };
  }
}
