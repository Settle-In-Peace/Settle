import { Module } from '@nestjs/common';
import { CfpbService } from './cfpb.service';
import { CfpbController } from './cfpb.controller';

@Module({
  providers: [CfpbService],
  controllers: [CfpbController],
  exports: [CfpbService],
})
export class CfpbModule {}
