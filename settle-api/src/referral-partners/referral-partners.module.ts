import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReferralPartner } from './entities/referral-partner.entity';
import { Referral } from './entities/referral.entity';
import { ReferralPartnersService } from './referral-partners.service';
import { ReferralPartnersController } from './referral-partners.controller';

@Module({
  imports: [TypeOrmModule.forFeature([ReferralPartner, Referral])],
  providers: [ReferralPartnersService],
  controllers: [ReferralPartnersController],
  exports: [ReferralPartnersService],
})
export class ReferralPartnersModule {}
