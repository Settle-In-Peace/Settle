import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportImport } from './entities/report-import.entity';
import { Debt } from '../entities/debt.entity';
import { ReportImportService } from './report-import.service';
import { ReportImportController } from './report-import.controller';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [TypeOrmModule.forFeature([ReportImport, Debt]), AiModule],
  providers: [ReportImportService],
  controllers: [ReportImportController],
})
export class ReportImportModule {}
