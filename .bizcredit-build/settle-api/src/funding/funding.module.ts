import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { CreditMonitorSnapshot } from '../credit-monitoring/entities/credit-monitor-snapshot.entity';
import { CardClick } from '../card-offers/entities/card-click.entity';
import { BusinessFundingIntake } from './entities/business-funding-intake.entity';
import { FundingLender } from './entities/funding-lender.entity';
import { FundingApplication } from './entities/funding-application.entity';
import { FundingDisclosureAcknowledgment } from './entities/funding-disclosure-acknowledgment.entity';
import { FundingService } from './funding.service';
import { FundingController } from './funding.controller';
import { FundingAdminController } from './funding-admin.controller';
import { AdminGuard } from '../admin/admin.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      BusinessFundingIntake,
      FundingLender,
      FundingApplication,
      FundingDisclosureAcknowledgment,
      ReportImport,
      CreditMonitorEnrollment,
      CreditMonitorSnapshot,
      CardClick,
    ]),
  ],
  controllers: [FundingController, FundingAdminController],
  providers: [FundingService, AdminGuard],
  exports: [FundingService],
})
export class FundingModule {}
