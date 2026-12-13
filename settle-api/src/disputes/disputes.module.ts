import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { ReferralPartnersModule } from '../referral-partners/referral-partners.module';
import { AcknowledgmentsModule } from '../acknowledgments/acknowledgments.module';
import { DisputeProModule } from '../dispute-pro/dispute-pro.module';
import { DisputesController } from './disputes.controller';
import { DisputeLettersService } from './dispute-letters.service';
import { DisputesService } from './disputes.service';
import { DisputeItem } from './entities/dispute-item.entity';
import { DisputeLetter } from './entities/dispute-letter.entity';
import { DisputeRound } from './entities/dispute-round.entity';

@Module({
  imports: [TypeOrmModule.forFeature([DisputeItem, DisputeRound, DisputeLetter, ReportImport]), ReferralPartnersModule, AcknowledgmentsModule, DisputeProModule],
  controllers: [DisputesController],
  providers: [DisputesService, DisputeLettersService],
  exports: [DisputesService, DisputeLettersService],
})
export class DisputesModule {}
