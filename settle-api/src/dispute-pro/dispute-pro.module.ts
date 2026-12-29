import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DisputeProService } from './dispute-pro.service';
import { CreditToolsEntitlementGuard } from './credit-tools-entitlement.guard';
import { DisputeProController } from './dispute-pro.controller';
import { DisputeProSubscription } from './entities/dispute-pro-subscription.entity';
import { User } from '../entities/user.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { StripeModule } from '../stripe/stripe.module';

@Module({
  imports: [TypeOrmModule.forFeature([DisputeProSubscription, User, CreditMonitorEnrollment, ReportImport]), StripeModule],
  providers: [DisputeProService, CreditToolsEntitlementGuard],
  controllers: [DisputeProController],
  exports: [DisputeProService, CreditToolsEntitlementGuard],
})
export class DisputeProModule {}
