import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LenderPullObservation } from './entities/lender-pull-observation.entity';
import { LenderPullsService } from './lender-pulls.service';
import { LenderPullsController } from './lender-pulls.controller';
import { DisputeProModule } from '../dispute-pro/dispute-pro.module';
import { ReportImport } from '../report-import/entities/report-import.entity';
import { User } from '../entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([LenderPullObservation, ReportImport, User]), DisputeProModule],
  controllers: [LenderPullsController],
  providers: [LenderPullsService],
  exports: [LenderPullsService],
})
export class LenderPullsModule {}
