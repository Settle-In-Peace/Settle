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

@Module({
  imports: [TypeOrmModule.forFeature([ReferralPartner, Referral, ReferralMilestone, SalesRep, RepCommission])],
  providers: [ReferralPartnersService],
  controllers: [ReferralPartnersController, PartnerProgressController],
  exports: [ReferralPartnersService],
})
export class ReferralPartnersModule {}
