import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportImport } from './entities/report-import.entity';
import { Debt } from '../entities/debt.entity';
import { ReportImportService } from './report-import.service';
import { ReportImportController } from './report-import.controller';
import { AiModule } from '../ai/ai.module';
import { ReferralPartnersModule } from '../referral-partners/referral-partners.module';

@Module({
  imports: [TypeOrmModule.forFeature([ReportImport, Debt]), AiModule, ReferralPartnersModule],
  providers: [ReportImportService],
  controllers: [ReportImportController],
  exports: [ReportImportService],
})
export class ReportImportModule {}
