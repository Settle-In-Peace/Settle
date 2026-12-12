import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CreditReport } from '../entities/credit-report.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { CreditBureauController } from './credit-bureau.controller';
import { ConsumerEnrollmentController } from './consumer-enrollment.controller';
import { CreditBureauService } from './credit-bureau.service';
import { MyFreeScoreNowProvider } from './providers/myfreescorenow.provider';
import { SmartCreditProvider } from './providers/smartcredit.provider';
import { IdiqPullService } from '../report-pull/idiq-pull.service';
import { ReportImportModule } from '../report-import/report-import.module';

@Module({
  imports: [TypeOrmModule.forFeature([CreditReport, CreditMonitorEnrollment]), ReportImportModule],
  controllers: [CreditBureauController, ConsumerEnrollmentController],
  providers: [CreditBureauService, MyFreeScoreNowProvider, SmartCreditProvider, IdiqPullService],
  exports: [CreditBureauService],
})
export class CreditBureauModule {}
