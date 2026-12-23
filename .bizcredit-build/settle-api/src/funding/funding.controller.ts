import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FundingService } from './funding.service';
import { BusinessIntakeDto } from './dto/business-intake.dto';

@Controller('funding')
@UseGuards(JwtAuthGuard)
export class FundingController {
  constructor(private readonly funding: FundingService) {}

  @Get('status')
  status(@Request() req: any) {
    return this.funding.getStatus(req.user.sub);
  }

  @Get('intake')
  intake(@Request() req: any) {
    return this.funding.getIntake(req.user.sub);
  }

  @Put('intake')
  saveIntake(@Request() req: any, @Body() dto: BusinessIntakeDto) {
    return this.funding.upsertIntake(req.user.sub, dto);
  }

  @Get('matches')
  matches(@Request() req: any) {
    return this.funding.getMatches(req.user.sub);
  }

  @Post('lenders/:lenderId/disclosure-acknowledgment')
  acknowledge(@Request() req: any, @Param('lenderId') lenderId: string) {
    return this.funding.acknowledgeDisclosure(req.user.sub, lenderId);
  }

  @Post('lenders/:lenderId/click')
  click(@Request() req: any, @Param('lenderId') lenderId: string) {
    return this.funding.clickLender(req.user.sub, lenderId);
  }
}
