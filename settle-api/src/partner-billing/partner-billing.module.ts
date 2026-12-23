import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StripeModule } from '../stripe/stripe.module';
import { PartnerSubscription } from '../referral-partners/entities/partner-subscription.entity';
import { PartnerBillingController } from './partner-billing.controller';

@Module({
  imports: [TypeOrmModule.forFeature([PartnerSubscription]), StripeModule],
  controllers: [PartnerBillingController],
})
export class PartnerBillingModule {}
