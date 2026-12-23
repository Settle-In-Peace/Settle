import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Debt } from '../entities/debt.entity';
import { SettlementLetter } from '../entities/settlement-letter.entity';
import { SettlementNegotiation, SettlementNegotiationStatus } from '../entities/settlement-negotiation.entity';
import { SettlementEvent, SettlementEventKind } from '../entities/settlement-event.entity';
import { generateSettlementOfferLetter, SettlementLetterInput } from './settlement-letters.service';

/**
 * Status workflow for a consumer-directed negotiation. The consumer manages
 * these transitions themselves — they reflect what the consumer has done or
 * received, not anything the software does for them.
 *
 * Forward path:  not_started → offer_drafted → offer_sent → awaiting_response
 *                → counter_received → agreement_in_writing → settled
 * Branches:      declined / stalled can occur once an offer is in flight.
 * Re-open:       a new offer round is always allowed from counter_received,
 *                declined, or stalled (back to offer_drafted).
 */
export const NEGOTIATION_TRANSITIONS: Record<SettlementNegotiationStatus, SettlementNegotiationStatus[]> = {
  not_started: ['offer_drafted'],
  offer_drafted: ['offer_sent', 'not_started'],
  offer_sent: ['awaiting_response', 'declined', 'stalled'],
  awaiting_response: ['counter_received', 'agreement_in_writing', 'declined', 'stalled'],
  counter_received: ['offer_drafted', 'agreement_in_writing', 'declined', 'stalled'],
  agreement_in_writing: ['settled', 'stalled'],
  settled: [],
  declined: ['offer_drafted'],
  stalled: ['offer_drafted'],
};

export function isValidTransition(from: SettlementNegotiationStatus, to: SettlementNegotiationStatus): boolean {
  if (from === to) return true; // idempotent re-save is fine
  return (NEGOTIATION_TRANSITIONS[from] || []).includes(to);
}

export interface GenerateLetterBody {
  debtId: string;
  identity: SettlementLetterInput['identity'];
  /** Consumer may override the recipient name/address when the collector differs. */
  creditorName?: string;
  recipientAddress?: string | null;
  accountLast4?: string | null;
  offerPercent: number;
  structure: 'lump_sum' | 'payment_plan';
  variant: 'standard' | 'pay_for_delete';
  paymentPlanMonths?: number | null;
  hardshipContext?: string | null;
}

@Injectable()
export class SettlementService {
  constructor(
    @InjectRepository(Debt) private debtsRepo: Repository<Debt>,
    @InjectRepository(SettlementLetter) private lettersRepo: Repository<SettlementLetter>,
    @InjectRepository(SettlementNegotiation) private negotiationsRepo: Repository<SettlementNegotiation>,
    @InjectRepository(SettlementEvent) private eventsRepo: Repository<SettlementEvent>,
  ) {}

  // ---------- letters ----------

  async generateLetter(userId: string, body: GenerateLetterBody) {
    const debt = await this.debtsRepo.findOne({ where: { id: body.debtId, userId } });
    if (!debt) throw new NotFoundException('Debt not found');

    const input: SettlementLetterInput = {
      identity: body.identity,
      creditorName: (body.creditorName || debt.creditor || '').trim(),
      recipientAddress: body.recipientAddress ?? null,
      accountLast4: body.accountLast4 ?? debt.accountLast4 ?? null,
      balance: Number(debt.balance),
      offerPercent: Number(body.offerPercent),
      structure: body.structure,
      variant: body.variant,
      paymentPlanMonths: body.paymentPlanMonths ?? null,
      hardshipContext: body.hardshipContext ?? null,
    };
    const letterBody = generateSettlementOfferLetter(input);

    const saved = await this.lettersRepo.save(this.lettersRepo.create({
      userId,
      debtId: debt.id,
      variant: body.variant,
      structure: body.structure,
      offerPercent: Number(body.offerPercent),
      offerAmount: Math.round((Number(debt.balance) * Number(body.offerPercent)) / 100 * 100) / 100,
      paymentPlanMonths: body.structure === 'payment_plan' ? body.paymentPlanMonths ?? undefined : undefined,
      recipientLabel: input.creditorName.slice(0, 255),
      body: letterBody,
    }));

    // Drafting a letter advances the tracker out of not_started automatically —
    // the consumer just did something real, and the tracker should reflect it.
    const negotiation = await this.getOrCreateNegotiation(userId, debt.id);
    if (negotiation.status === 'not_started') {
      negotiation.status = 'offer_drafted';
      await this.negotiationsRepo.save(negotiation);
    }
    return { letter: saved, negotiation };
  }

  async listLetters(userId: string, debtId?: string) {
    return this.lettersRepo.find({
      where: debtId ? { userId, debtId } : { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async getLetter(userId: string, id: string) {
    const letter = await this.lettersRepo.findOne({ where: { id, userId } });
    if (!letter) throw new NotFoundException('Letter not found');
    return letter;
  }

  async updateLetterBody(userId: string, id: string, body: string) {
    const letter = await this.getLetter(userId, id);
    const clean = (body || '').trim();
    if (clean.length < 200) throw new BadRequestException('Letter body is too short — the settlement offer content must be intact');
    if (clean.length > 20000) throw new BadRequestException('Letter body exceeds the maximum length');
    letter.body = body;
    return this.lettersRepo.save(letter);
  }

  async deleteLetter(userId: string, id: string) {
    const letter = await this.getLetter(userId, id);
    await this.lettersRepo.delete({ id: letter.id });
    return { deleted: true };
  }

  // ---------- negotiation tracker ----------

  async getOrCreateNegotiation(userId: string, debtId: string): Promise<SettlementNegotiation> {
    const existing = await this.negotiationsRepo.findOne({ where: { userId, debtId } });
    if (existing) return existing;
    return this.negotiationsRepo.save(this.negotiationsRepo.create({ userId, debtId, status: 'not_started' }));
  }

  async listNegotiations(userId: string) {
    return this.negotiationsRepo.find({ where: { userId } });
  }

  async getNegotiation(userId: string, debtId: string) {
    const debt = await this.debtsRepo.findOne({ where: { id: debtId, userId } });
    if (!debt) throw new NotFoundException('Debt not found');
    const negotiation = await this.getOrCreateNegotiation(userId, debtId);
    const events = await this.eventsRepo.find({
      where: { userId, negotiationId: negotiation.id },
      order: { eventDate: 'DESC', createdAt: 'DESC' },
    });
    return { negotiation, events, allowedTransitions: NEGOTIATION_TRANSITIONS[negotiation.status as SettlementNegotiationStatus] || [] };
  }

  async updateNegotiationStatus(userId: string, debtId: string, status: SettlementNegotiationStatus) {
    if (!NEGOTIATION_TRANSITIONS[status]) throw new BadRequestException(`Unknown negotiation status: ${status}`);
    const negotiation = await this.getOrCreateNegotiation(userId, debtId);
    if (!isValidTransition(negotiation.status as SettlementNegotiationStatus, status)) {
      throw new BadRequestException(
        `Cannot move from "${negotiation.status}" to "${status}". Allowed next steps: ${(NEGOTIATION_TRANSITIONS[negotiation.status as SettlementNegotiationStatus] || []).join(', ') || 'none — this negotiation is complete'}`,
      );
    }
    negotiation.status = status;
    return this.negotiationsRepo.save(negotiation);
  }

  // ---------- event log ----------

  async addEvent(userId: string, debtId: string, input: {
    kind: SettlementEventKind;
    amount?: number | null;
    percent?: number | null;
    channel?: string | null;
    notes?: string | null;
    eventDate?: string | null;
  }) {
    if (!['offer_made', 'counter_received', 'note'].includes(input.kind)) {
      throw new BadRequestException('Event kind must be offer_made, counter_received, or note');
    }
    if (input.kind !== 'note') {
      if (input.amount != null && (!Number.isFinite(Number(input.amount)) || Number(input.amount) <= 0)) {
        throw new BadRequestException('Amount must be a positive number');
      }
    }
    if (input.percent != null && (Number(input.percent) < 1 || Number(input.percent) > 100)) {
      throw new BadRequestException('Percent must be between 1 and 100');
    }
    const negotiation = await this.getOrCreateNegotiation(userId, debtId);
    const eventDate = input.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)
      ? input.eventDate
      : new Date().toISOString().slice(0, 10);
    return this.eventsRepo.save(this.eventsRepo.create({
      userId,
      negotiationId: negotiation.id,
      kind: input.kind,
      amount: input.amount ?? undefined,
      percent: input.percent ?? undefined,
      channel: input.channel?.slice(0, 40) || undefined,
      notes: input.notes?.slice(0, 4000) || undefined,
      eventDate,
    }));
  }

  async updateEvent(userId: string, eventId: string, input: Partial<{ amount: number; percent: number; channel: string; notes: string; eventDate: string }>) {
    const event = await this.eventsRepo.findOne({ where: { id: eventId, userId } });
    if (!event) throw new NotFoundException('Event not found');
    if (input.eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)) {
      throw new BadRequestException('eventDate must be YYYY-MM-DD');
    }
    Object.assign(event, {
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.percent !== undefined ? { percent: input.percent } : {}),
      ...(input.channel !== undefined ? { channel: input.channel?.slice(0, 40) } : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.slice(0, 4000) } : {}),
      ...(input.eventDate !== undefined ? { eventDate: input.eventDate } : {}),
    });
    return this.eventsRepo.save(event);
  }

  async deleteEvent(userId: string, eventId: string) {
    const event = await this.eventsRepo.findOne({ where: { id: eventId, userId } });
    if (!event) throw new NotFoundException('Event not found');
    await this.eventsRepo.delete({ id: event.id });
    return { deleted: true };
  }
}
