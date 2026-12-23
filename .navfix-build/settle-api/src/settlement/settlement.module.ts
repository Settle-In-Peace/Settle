import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettlementService } from './settlement.service';
import { SettlementController } from './settlement.controller';
import { Debt } from '../entities/debt.entity';
import { SettlementLetter } from '../entities/settlement-letter.entity';
import { SettlementNegotiation } from '../entities/settlement-negotiation.entity';
import { SettlementEvent } from '../entities/settlement-event.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Debt, SettlementLetter, SettlementNegotiation, SettlementEvent])],
  controllers: [SettlementController],
  providers: [SettlementService],
  exports: [SettlementService],
})
export class SettlementModule {}
