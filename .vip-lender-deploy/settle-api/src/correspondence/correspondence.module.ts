import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CorrespondenceService } from './correspondence.service';
import { CorrespondenceController } from './correspondence.controller';
import { Correspondence } from './entities/correspondence.entity';
import { DisputeItem } from '../disputes/entities/dispute-item.entity';
import { AiModule } from '../ai/ai.module';
import { DisputeProModule } from '../dispute-pro/dispute-pro.module';

@Module({
  imports: [TypeOrmModule.forFeature([Correspondence, DisputeItem]), AiModule, DisputeProModule],
  providers: [CorrespondenceService],
  controllers: [CorrespondenceController],
})
export class CorrespondenceModule {}
