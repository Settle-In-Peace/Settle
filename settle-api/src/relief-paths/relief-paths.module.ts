import { Module } from '@nestjs/common';
import { ReliefPathsController } from './relief-paths.controller';
import { LettersService } from './letters.service';

@Module({
  controllers: [ReliefPathsController],
  providers: [LettersService],
  exports: [LettersService],
})
export class ReliefPathsModule {}
