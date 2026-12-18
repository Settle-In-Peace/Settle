import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailModule } from '../email/email.module';
import { BehavioralEmailLog } from '../entities/behavioral-email-log.entity';
import { BehavioralTriggersService } from './behavioral-triggers.service';

@Module({
  imports: [TypeOrmModule.forFeature([BehavioralEmailLog]), EmailModule],
  providers: [BehavioralTriggersService],
})
export class BehavioralTriggersModule {}
