import { Module } from '@nestjs/common';
import { ReferralPartnersModule } from '../referral-partners/referral-partners.module';
import { ReliefPathsController } from './relief-paths.controller';
import { LettersService } from './letters.service';

@Module({
  imports: [ReferralPartnersModule],
  controllers: [ReliefPathsController],
  providers: [LettersService],
  exports: [LettersService],
})
export class ReliefPathsModule {}
