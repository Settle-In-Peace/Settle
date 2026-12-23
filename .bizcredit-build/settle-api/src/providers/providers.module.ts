import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProvidersService } from './providers.service';
import { ProvidersController } from './providers.controller';
import { Provider } from '../entities/provider.entity';
import { ExclusiveWaitlistEntry } from '../entities/exclusive-waitlist.entity';
import { CrmModule } from '../crm/crm.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [TypeOrmModule.forFeature([Provider, ExclusiveWaitlistEntry]), CrmModule, EmailModule],
  controllers: [ProvidersController],
  providers: [ProvidersService],
  exports: [ProvidersService],
})
export class ProvidersModule {}