import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../entities/user.entity';
import { DisputesModule } from '../disputes/disputes.module';
import { EmailModule } from '../email/email.module';
import { LobService } from './lob.service';
import { SprintMailController } from './sprint-mail.controller';
import { SprintMailService } from './sprint-mail.service';
import { SprintMailStripeService } from './sprint-mail-stripe.service';
import { SprintMailLetter } from './entities/sprint-mail-letter.entity';
import { SprintMailOrder } from './entities/sprint-mail-order.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([SprintMailOrder, SprintMailLetter, User]),
    DisputesModule,
    EmailModule,
  ],
  controllers: [SprintMailController],
  providers: [SprintMailService, SprintMailStripeService, LobService],
  exports: [SprintMailService],
})
export class SprintMailModule {}
