import { BadRequestException, HttpException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Correspondence, CorrespondenceType } from './entities/correspondence.entity';
import { DisputeItem } from '../disputes/entities/dispute-item.entity';
import { LlmClientService, LlmNotConfiguredError, LlmUpstreamError } from '../ai/llm-client.service';
import { DisputeProService } from '../dispute-pro/dispute-pro.service';

const MAX_SOURCE_CHARS = 60_000;

const ANALYSIS_SYSTEM = `You are a consumer-correspondence analysis engine for a credit-education product. You receive raw text extracted from a letter a consumer received (from a creditor, debt collector, credit bureau, court, or other sender) and return strict JSON only — no commentary, no markdown.

Output shape:
{
  "type": "collection_demand" | "bureau_response" | "validation_notice" | "settlement_offer" | "lawsuit" | "tax_form" | "account_statement" | "other",
  "sender": string | null,
  "senderKind": "original_creditor" | "third_party_collector" | "bureau" | "court" | "unknown",
  "accountLast4": string | null,      // digits only, max 4
  "amountDemanded": number | null,    // the dollar amount the letter asks for NOW (not full balance)
  "deadline": string | null,          // ISO date of the most important printed deadline
  "summary": string,                  // 2-3 plain-English sentences: what this letter actually is
  "keyFacts": string[],               // up to 6 bullets of what matters — amounts, dates, threats, rights mentioned
  "urgency": "immediate" | "soon" | "informational",
  "options": [                        // 2-4 honest options, most practical first
    { "label": string, "body": string, "tradeoff": string }
  ],
  "warnings": string[],               // things consumers get wrong about this letter type
  "responseType": "debt_validation" | "hardship_inquiry" | "cease_communication" | "bureau_followup" | "none"
}

Rules — follow them exactly, they exist to protect the consumer:
- EDUCATIONAL posture: you inform, you never instruct. Frame options as choices the consumer makes. Never predict outcomes.
- LAWSUIT DETECTION IS SACROSACKED: if the document is or resembles a summons, complaint, court filing, or anything mentioning a court case number or a deadline to respond/appear, type MUST be "lawsuit", urgency MUST be "immediate", and the first warning MUST say the consumer should consult a licensed attorney promptly and that responding deadlines in court are strict. Never draft responses to lawsuits — responseType must be "none".
- senderKind matters enormously: original creditors are generally NOT bound by the FDCPA (California's Rosenthal Act is a notable exception); third-party collectors ARE. Reflect this accurately in options and warnings.
- A cease-communication letter stops contact only — never the debt, credit reporting, charge-off, interest, or litigation. If relevant, say so plainly in warnings.
- Never advise the consumer to ignore any letter. Never advise non-payment as a strategy — present negotiation/settlement/hardship as options the consumer weighs.
- Use null for any value not printed. Never invent amounts, dates, or account numbers.`;

@Injectable()
export class CorrespondenceService {
  private readonly logger = new Logger(CorrespondenceService.name);

  constructor(
    @InjectRepository(Correspondence)
    private readonly repo: Repository<Correspondence>,
    @InjectRepository(DisputeItem)
    private readonly items: Repository<DisputeItem>,
    private readonly llm: LlmClientService,
    private readonly disputePro: DisputeProService,
  ) {}

  async analyze(userId: string, text: string) {
    // First letter analysis is free; ongoing analysis is a Dispute Pro feature.
    if (!(await this.disputePro.entitled(userId))) {
      const priorCount = await this.repo.count({ where: { userId } });
      if (priorCount >= 1) {
        throw new HttpException(
          {
            message:
              'Your first letter analysis is free. Unlimited correspondence analysis is part of Dispute Pro — a flat monthly software subscription.',
            upgradeRequired: true,
          },
          402,
        );
      }
    }
    const trimmed = (text || '')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (trimmed.length < 100) {
      throw new BadRequestException(
        'Not enough text came out of that file — if it is a photo, try sharper lighting and a flatter page.',
      );
    }
    const source = trimmed.slice(0, MAX_SOURCE_CHARS);

    let analysis: Record<string, any> | null;
    try {
      analysis = await this.llm.chatJson<Record<string, any>>(
        [
          { role: 'system', content: ANALYSIS_SYSTEM },
          { role: 'user', content: `Letter text:\n\n${source}` },
        ],
        {
          maxTokens: 4000,
          temperature: 0,
          timeoutMs: 60_000,
          userId,
          providerHint: 'gemini-free',
        },
      );
    } catch (err) {
      if (err instanceof LlmNotConfiguredError) throw err;
      this.logger.error(`correspondence analysis upstream error: ${err}`);
      if (err instanceof LlmUpstreamError) {
        throw new ServiceUnavailableException(
          'Letter analysis is temporarily unavailable — please try again in a few minutes.',
        );
      }
      throw new BadRequestException('Could not analyze this letter — try a clearer scan.');
    }
    if (!analysis || !analysis.type) {
      throw new BadRequestException('Could not analyze this letter — try a clearer scan.');
    }

    // Link to the dispute inventory by account last-4 when it matches.
    let linkedItemId: string | undefined;
    const last4 = typeof analysis.accountLast4 === 'string'
      ? analysis.accountLast4.replace(/\D/g, '').slice(-4)
      : '';
    if (last4) {
      const match = await this.items.findOne({ where: { userId, accountLast4: last4 } });
      if (match) linkedItemId = match.id;
    }

    const record = await this.repo.save(
      this.repo.create({
        userId,
        type: (Object.values(CorrespondenceType) as string[]).includes(analysis.type)
          ? analysis.type
          : CorrespondenceType.OTHER,
        sender: typeof analysis.sender === 'string' ? analysis.sender.slice(0, 255) : null,
        senderKind: typeof analysis.senderKind === 'string' ? analysis.senderKind.slice(0, 40) : 'unknown',
        accountLast4: last4 || null,
        amountDemanded: typeof analysis.amountDemanded === 'number' ? analysis.amountDemanded : null,
        deadline: typeof analysis.deadline === 'string' ? analysis.deadline.slice(0, 40) : null,
        analysis,
        disputeItemId: linkedItemId,
        sourceChars: source.length,
      }),
    );

    return {
      id: record.id,
      type: record.type,
      sender: record.sender,
      senderKind: record.senderKind,
      accountLast4: record.accountLast4,
      linkedDisputeItem: Boolean(linkedItemId),
      analysis,
      disclaimer:
        'SI analysis is educational software output — not legal advice. You decide what is accurate and what to do. For anything involving a court, consult a licensed attorney.',
    };
  }

  async list(userId: string) {
    return this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }
}
