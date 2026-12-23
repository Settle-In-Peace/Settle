import { Body, Controller, Get, Post, Request, UseGuards } from '@nestjs/common';
import { CorrespondenceService } from './correspondence.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';

@Controller('correspondence')
@UseGuards(JwtAuthGuard)
export class CorrespondenceController {
  constructor(private readonly service: CorrespondenceService) {}

  @RequiresVerifiedEmail()
  @Post('analyze')
  analyze(@Request() req, @Body() body: { text?: string }) {
    return this.service.analyze(req.user.sub, body?.text || '');
  }

  @Get()
  list(@Request() req) {
    return this.service.list(req.user.sub);
  }
}
