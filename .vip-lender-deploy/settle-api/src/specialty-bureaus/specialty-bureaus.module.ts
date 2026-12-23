import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserSpecialtyBureau } from './entities/user-specialty-bureau.entity';
import { SpecialtyBureausService } from './specialty-bureaus.service';
import { SpecialtyBureausController } from './specialty-bureaus.controller';

@Module({
  imports: [TypeOrmModule.forFeature([UserSpecialtyBureau])],
  controllers: [SpecialtyBureausController],
  providers: [SpecialtyBureausService],
  exports: [SpecialtyBureausService],
})
export class SpecialtyBureausModule {}
