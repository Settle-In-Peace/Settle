import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { AdminController } from './admin.controller';
import { AdminCrmController } from './admin-crm.controller';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { Provider } from '../entities/provider.entity';
import { Lead } from '../entities/lead.entity';
import { Match } from '../entities/match.entity';
import { User } from '../entities/user.entity';
import { NurtureSequence } from '../close-flow/nurture-sequence.entity';
import { CreditMonitorEnrollment } from '../credit-monitoring/entities/credit-monitor-enrollment.entity';
import { EmailModule } from '../email/email.module';
import { MatchingModule } from '../matching/matching.module';
import { ProvidersModule } from '../providers/providers.module';

@Module({
  imports: [
    JwtModule.register({}),
    TypeOrmModule.forFeature([Provider, Lead, Match, User, NurtureSequence, CreditMonitorEnrollment]),
    EmailModule,
    MatchingModule,
    ProvidersModule,
  ],
  controllers: [AdminController, AdminCrmController],
  providers: [AdminService, AdminGuard],
})
export class AdminModule {}
