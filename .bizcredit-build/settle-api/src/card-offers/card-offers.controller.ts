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
import { IsIn } from 'class-validator';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CardOffersService } from './card-offers.service';
import { StackItemStatus } from './entities/card-stack-item.entity';
import { ReportImport } from '../report-import/entities/report-import.entity';

class StatusDto {
  @IsIn(['queued', 'applied', 'approved', 'declined', 'skipped'])
  status: StackItemStatus;
}

class ClickDto {
  @IsIn(['apply', 'prequal', 'visit'])
  kind: 'apply' | 'prequal' | 'visit';
}

@Controller('card-offers')
export class CardOffersController {
  constructor(
    private readonly cardOffers: CardOffersService,
    @InjectRepository(ReportImport)
    private readonly importsRepo: Repository<ReportImport>,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('catalog')
  catalog(@Request() req: any) {
    return this.cardOffers.catalog(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Get('shelf')
  shelf() {
    return this.cardOffers.shelf();
  }

  @UseGuards(JwtAuthGuard)
  @Post('stack/:offerId')
  add(@Request() req: any, @Param('offerId') offerId: string) {
    return this.cardOffers.addToStack(req.user.sub, offerId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('stack/:offerId')
  remove(@Request() req: any, @Param('offerId') offerId: string) {
    return this.cardOffers.removeFromStack(req.user.sub, offerId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('stack/:offerId')
  status(@Request() req: any, @Param('offerId') offerId: string, @Body() body: StatusDto) {
    return this.cardOffers.updateStatus(req.user.sub, offerId, body.status);
  }

  @UseGuards(JwtAuthGuard)
  @Get('stack/plan')
  async plan(@Request() req: any) {
    // Count hard inquiries dated within the last 12 months in the user's
    // latest imported report — drives how conservative wave 1 is.
    let activeInquiries: number | null = null;
    try {
      const latest = await this.importsRepo.findOne({
        where: { userId: req.user.sub },
        order: { createdAt: 'DESC' },
      });
      const inquiries = (latest?.bureauData as { inquiries?: { date?: string }[] } | null)?.inquiries;
      if (Array.isArray(inquiries)) {
        const cutoff = new Date();
        cutoff.setFullYear(cutoff.getFullYear() - 1);
        activeInquiries = inquiries.filter((i) => {
          if (!i?.date) return false;
          const d = new Date(i.date);
          return !isNaN(d.getTime()) && d >= cutoff;
        }).length;
      }
    } catch {
      activeInquiries = null;
    }
    return this.cardOffers.plan(req.user.sub, activeInquiries);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':offerId/click')
  click(@Request() req: any, @Param('offerId') offerId: string, @Body() body: ClickDto) {
    return this.cardOffers.click(req.user.sub, offerId, body.kind);
  }
}
