import { Controller, Get, Post, Request, UseGuards } from '@nestjs/common';
import { DisputeProService } from './dispute-pro.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequiresVerifiedEmail } from '../auth/requires-verified-email.decorator';

@Controller('dispute-pro')
@UseGuards(JwtAuthGuard)
export class DisputeProController {
  constructor(private readonly service: DisputeProService) {}

  @Get('status')
  status(@Request() req) {
    return this.service.getStatus(req.user.sub);
  }

  @RequiresVerifiedEmail()
  @Post('checkout')
  checkout(@Request() req) {
    return this.service.createCheckout(req.user.sub);
  }
}
