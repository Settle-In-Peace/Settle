import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CardOffer } from './entities/card-offer.entity';
import { CardStackItem } from './entities/card-stack-item.entity';
import { CardClick } from './entities/card-click.entity';
import { CardOffersService } from './card-offers.service';
import { CardOffersController } from './card-offers.controller';
import { ReportImport } from '../report-import/entities/report-import.entity';

@Module({
  imports: [TypeOrmModule.forFeature([CardOffer, CardStackItem, CardClick, ReportImport])],
  controllers: [CardOffersController],
  providers: [CardOffersService],
  exports: [CardOffersService],
})
export class CardOffersModule {}
