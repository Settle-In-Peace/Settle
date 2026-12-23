import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EsignSignature } from '../entities/esign-signature.entity';
import { EsignModule } from '../esign/esign.module';
import { AcknowledgmentsController } from './acknowledgments.controller';
import { AcknowledgmentsService } from './acknowledgments.service';

/**
 * Consumer acknowledgment module ("no-lawsuit gate").
 *
 * Reuses the existing esign infrastructure: records are esign_signatures
 * rows written through EsignService — this module only adds the
 * acknowledgment-specific document type, canonical versioned text, and the
 * four-checkbox validation. No parallel signature system.
 */
@Module({
  imports: [TypeOrmModule.forFeature([EsignSignature]), EsignModule],
  controllers: [AcknowledgmentsController],
  providers: [AcknowledgmentsService],
  exports: [AcknowledgmentsService],
})
export class AcknowledgmentsModule {}
