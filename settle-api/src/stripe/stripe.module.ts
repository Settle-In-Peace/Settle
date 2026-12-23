import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Provider } from '../entities/provider.entity';
import { Lead } from '../entities/lead.entity';
import { User } from '../entities/user.entity';
import { CoachingSubscription } from '../entities/coaching-subscription.entity';
import { SmsAlertSubscription } from '../sms-alerts/entities/sms-alert-subscription.entity';
import { DisputeProSubscription } from '../dispute-pro/entities/dispute-pro-subscription.entity';
import { PartnerSubscription } from '../referral-partners/entities/partner-subscription.entity';
import { Org } from '../seats/org.entity';
import { StripeService } from './stripe.service';
import { StripeController } from './stripe.controller';
import { ProvidersModule } from '../providers/providers.module';
import { EmailModule } from '../email/email.module';
import { CloseFlowModule } from '../close-flow/close-flow.module';
import { SiCreditsModule } from '../si-credits/si-credits.module';

@Module({
  imports: [TypeOrmModule.forFeature([Provider, Lead, User, CoachingSubscription, SmsAlertSubscription, Org, DisputeProSubscription, PartnerSubscription]), ProvidersModule, EmailModule, CloseFlowModule, SiCreditsModule],
  controllers: [StripeController],
  providers: [StripeService],
  exports: [StripeService],
})
export class StripeModule {}
