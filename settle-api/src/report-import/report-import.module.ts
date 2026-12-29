import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportImport } from './entities/report-import.entity';
import { Debt } from '../entities/debt.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { ReportImportService } from './report-import.service';
import { ReportImportController } from './report-import.controller';
import { AiModule } from '../ai/ai.module';
import { ReferralPartnersModule } from '../referral-partners/referral-partners.module';
import { LenderPullsModule } from '../lender-pulls/lender-pulls.module';
import { ConsumerReferralsModule } from '../consumer-referrals/consumer-referrals.module';
import { DisputeProModule } from '../dispute-pro/dispute-pro.module';

@Module({
  imports: [TypeOrmModule.forFeature([ReportImport, Debt, CreditMonitorEnrollment]), AiModule, ReferralPartnersModule, LenderPullsModule, ConsumerReferralsModule, DisputeProModule],
  providers: [ReportImportService],
  controllers: [ReportImportController],
  exports: [ReportImportService],
})
export class ReportImportModule {}
