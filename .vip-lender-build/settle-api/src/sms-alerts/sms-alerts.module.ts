import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TelnyxService } from '../auth/telnyx.service';
import { User } from '../entities/user.entity';
import { StripeModule } from '../stripe/stripe.module';
import { DisputeProModule } from '../dispute-pro/dispute-pro.module';
import { DisputeItem } from '../disputes/entities/dispute-item.entity';
import { DisputeLetter } from '../disputes/entities/dispute-letter.entity';
import { DisputeRound } from '../disputes/entities/dispute-round.entity';
import { SmsAlertLog } from './entities/sms-alert-log.entity';
import { SmsAlertSubscription } from './entities/sms-alert-subscription.entity';
import { SmsAlertsController } from './sms-alerts.controller';
import { SmsAlertsService } from './sms-alerts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SmsAlertSubscription,
      SmsAlertLog,
      User,
      DisputeRound,
      DisputeLetter,
      DisputeItem,
    ]),
    StripeModule,
    DisputeProModule,
  ],
  controllers: [SmsAlertsController],
  providers: [SmsAlertsService, TelnyxService],
  exports: [SmsAlertsService],
})
export class SmsAlertsModule {}
