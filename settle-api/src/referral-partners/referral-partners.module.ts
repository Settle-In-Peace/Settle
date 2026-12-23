import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReferralPartner } from './entities/referral-partner.entity';
import { Referral } from './entities/referral.entity';
import { ReferralMilestone } from './entities/referral-milestone.entity';
import { SalesRep } from './entities/sales-rep.entity';
import { RepCommission } from './entities/rep-commission.entity';
import { PartnerProgressController } from './partner-progress.controller';
import { ReferralPartnersService } from './referral-partners.service';
import { ReferralPartnersController } from './referral-partners.controller';
import { EmailModule } from '../email/email.module';
import { User } from '../entities/user.entity';
import { ConsumerReferralCode } from '../consumer-referrals/entities/consumer-referral-code.entity';
import { ConsumerReferral } from '../consumer-referrals/entities/consumer-referral.entity';
import { PartnerSubscription } from './entities/partner-subscription.entity';
import { StripeModule } from '../stripe/stripe.module';

@Module({
  imports: [TypeOrmModule.forFeature([ReferralPartner, Referral, ReferralMilestone, SalesRep, RepCommission, User, ConsumerReferralCode, ConsumerReferral, PartnerSubscription]), EmailModule, StripeModule],
  providers: [ReferralPartnersService],
  controllers: [ReferralPartnersController, PartnerProgressController],
  exports: [ReferralPartnersService],
})
export class ReferralPartnersModule {}
