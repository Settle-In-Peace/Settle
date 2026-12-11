import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportPullController } from './report-pull.controller';
import { IdiqPullService } from './idiq-pull.service';
import { ReportImportModule } from '../report-import/report-import.module';

@Module({
  imports: [TypeOrmModule.forFeature([]), ReportImportModule],
  controllers: [ReportPullController],
  providers: [IdiqPullService],
})
export class ReportPullModule {}
