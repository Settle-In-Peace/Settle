import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DisputeProService } from './dispute-pro.service';
import { DisputeProController } from './dispute-pro.controller';
import { DisputeProSubscription } from './entities/dispute-pro-subscription.entity';
import { User } from '../entities/user.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { StripeModule } from '../stripe/stripe.module';

@Module({
  imports: [TypeOrmModule.forFeature([DisputeProSubscription, User, CreditMonitorEnrollment]), StripeModule],
  providers: [DisputeProService],
  controllers: [DisputeProController],
  exports: [DisputeProService],
})
export class DisputeProModule {}
