import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SuggestionsService } from './suggestions.service';
import { SuggestionsController } from './suggestions.controller';
import { DisputeItem } from '../disputes/entities/dispute-item.entity';
import { DisputeRound } from '../disputes/entities/dispute-round.entity';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { CfpbModule } from '../cfpb/cfpb.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([DisputeItem, DisputeRound, ReportImport, CreditMonitorEnrollment]),
    CfpbModule,
  ],
  providers: [SuggestionsService],
  controllers: [SuggestionsController],
  exports: [SuggestionsService],
})
export class SuggestionsModule {}
