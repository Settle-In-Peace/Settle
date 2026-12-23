import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConsumerReferralCode } from './entities/consumer-referral-code.entity';
import { ConsumerReferral } from './entities/consumer-referral.entity';
import { ConsumerReferralsController } from './consumer-referrals.controller';
import { ConsumerReferralsService } from './consumer-referrals.service';

@Module({
  imports: [TypeOrmModule.forFeature([ConsumerReferralCode, ConsumerReferral])],
  controllers: [ConsumerReferralsController],
  providers: [ConsumerReferralsService],
  exports: [ConsumerReferralsService],
})
export class ConsumerReferralsModule {}
