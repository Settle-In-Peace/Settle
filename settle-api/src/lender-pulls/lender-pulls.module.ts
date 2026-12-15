import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LenderPullObservation } from './entities/lender-pull-observation.entity';
import { LenderPullsService } from './lender-pulls.service';
import { LenderPullsController } from './lender-pulls.controller';

@Module({
  imports: [TypeOrmModule.forFeature([LenderPullObservation])],
  controllers: [LenderPullsController],
  providers: [LenderPullsService],
  exports: [LenderPullsService],
})
export class LenderPullsModule {}
