import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EsignSignature } from '../entities/esign-signature.entity';
import { EsignService } from '../esign/esign.service';
import {
  ACKNOWLEDGMENT_CLOSING,
  ACKNOWLEDGMENT_DOCUMENT_ID,
  ACKNOWLEDGMENT_INTRO,
  ACKNOWLEDGMENT_STATEMENTS,
  ACKNOWLEDGMENT_TEXT_VERSION,
  ACKNOWLEDGMENT_TITLE,
  composeAcknowledgmentText,
} from './acknowledgment-text';

export interface SignAcknowledgmentInput {
  fullName: string;
  checkboxSelfService: boolean;
  checkboxNoGuarantee: boolean;
  checkboxOwnReview: boolean;
  checkboxFreeDisputeRight: boolean;
}

export interface SignerContext {
  ip?: string;
  userAgent?: string;
}

/**
 * Consumer acknowledgment service ("no-lawsuit gate").
 *
 * This does NOT build a parallel signature system: acknowledgment records
 * ARE esign_signatures rows, written through EsignService so hashing,
 * server-side timestamps, and the IP/user-agent evidence trail all follow
 * the existing e-sign audit model. The acknowledgment is simply a document
 * type (document_id = 'consumer-acknowledgment') within that infrastructure,
 * signed as text rather than as a rendered PDF.
 *
 * Rows are immutable — there is no update or delete path anywhere. When the
 * canonical text changes, ACKNOWLEDGMENT_TEXT_VERSION is bumped and users
 * sign again; the old rows remain as historical evidence.
 */
@Injectable()
export class AcknowledgmentsService {
  constructor(
    @InjectRepository(EsignSignature)
    private readonly signatures: Repository<EsignSignature>,
    private readonly esign: EsignService,
  ) {}

  /** Latest acknowledgment signature for a user, any text version. */
  private latestRow(userId: string) {
    return this.signatures.findOne({
      where: { userId, documentId: ACKNOWLEDGMENT_DOCUMENT_ID },
      order: { signedAt: 'DESC' },
    });
  }

  /** True only when the user's latest acknowledgment is on the CURRENT text
   *  version — older versions require re-signing. */
  async hasCurrentAcknowledgment(userId: string): Promise<boolean> {
    let row: EsignSignature | null;
    try {
      row = await this.latestRow(userId);
    } catch {
      // Fail closed for the enforcement gate: if the audit store is
      // unreadable we cannot verify the acknowledgment, so generation must
      // not proceed. The status endpoint degrades separately.
      return false;
    }
    return Boolean(row && row.textVersion === ACKNOWLEDGMENT_TEXT_VERSION);
  }

  /** Status payload for the signed-in user. Always includes the current
   *  canonical text + statements so clients render server truth rather than
   *  a driftable local copy. */
  async status(userId: string) {
    let row: EsignSignature | null = null;
    try {
      row = await this.latestRow(userId);
    } catch {
      row = null;
    }
    const current = Boolean(
      row && row.textVersion === ACKNOWLEDGMENT_TEXT_VERSION,
    );
    return {
      signed: current,
      currentVersion: ACKNOWLEDGMENT_TEXT_VERSION,
      title: ACKNOWLEDGMENT_TITLE,
      intro: ACKNOWLEDGMENT_INTRO,
      statements: ACKNOWLEDGMENT_STATEMENTS,
      closing: ACKNOWLEDGMENT_CLOSING,
      latest: row
        ? {
            id: row.id,
            signerName: row.signerName,
            textVersion: row.textVersion,
            signedAt: row.signedAt,
            ipAddress: row.ipAddress,
            documentText: row.documentText,
            documentSha256: row.documentSha256,
            auditSha256: row.auditSha256,
            isCurrentVersion: current,
          }
        : null,
    };
  }

  /**
   * Record the acknowledgment as an immutable esign audit row.
   *
   * Server-side validation is authoritative: all four checkboxes must be
   * affirmatively true and a typed full name is required. The signed text is
   * composed server-side from the canonical constant — the client cannot
   * influence what the record says was affirmed. IP and user agent come from
   * the request, never the body.
   */
  async sign(
    userId: string,
    input: SignAcknowledgmentInput,
    ctx: SignerContext,
  ) {
    const missing: string[] = [];
    if (input.checkboxSelfService !== true) missing.push('checkboxSelfService');
    if (input.checkboxNoGuarantee !== true) missing.push('checkboxNoGuarantee');
    if (input.checkboxOwnReview !== true) missing.push('checkboxOwnReview');
    if (input.checkboxFreeDisputeRight !== true)
      missing.push('checkboxFreeDisputeRight');
    if (missing.length) {
      throw new BadRequestException(
        `Each statement requires its own affirmative check — missing: ${missing.join(', ')}`,
      );
    }

    const fullName = (input.fullName || '').trim().replace(/\s+/g, ' ');
    if (fullName.length < 2) {
      throw new BadRequestException('Type your full legal name to sign');
    }
    if (!/\s/.test(fullName)) {
      throw new BadRequestException(
        'Type your full legal name (first and last) to sign',
      );
    }

    const documentText = composeAcknowledgmentText(fullName);

    let result: Awaited<ReturnType<EsignService['sign']>>;
    try {
      result = await this.esign.sign(
        userId,
        {
          documentTitle: ACKNOWLEDGMENT_TITLE,
          documentId: ACKNOWLEDGMENT_DOCUMENT_ID,
          documentText,
          signerName: fullName,
          signatureMethod: 'typed',
          textVersion: ACKNOWLEDGMENT_TEXT_VERSION,
        },
        { ip: ctx.ip, userAgent: ctx.userAgent },
      );
    } catch (e) {
      if (e instanceof ServiceUnavailableException) throw e;
      throw e;
    }

    return {
      success: true,
      signed: true,
      textVersion: ACKNOWLEDGMENT_TEXT_VERSION,
      signature: result.signature,
    };
  }
}
