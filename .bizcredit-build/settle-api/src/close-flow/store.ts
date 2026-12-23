import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NurtureSequence } from './nurture-sequence.entity';
import { CloseFlowEvent } from './close-flow-event.entity';
import type { FunnelEvent, NurtureRow, SequenceStatus } from './close-flow.types';

/**
 * Store abstraction — the ONLY per-stack file in the shared module.
 * TypeORM sites use this file as-is; the Supabase-js site (Prime) swaps it
 * for a supabase client implementing the same methods (see
 * docs/SI_CLOSE_FLOW.md § store adapters).
 */
export abstract class CloseFlowStore {
  abstract insert(row: Partial<NurtureRow>): Promise<NurtureRow>;
  abstract update(id: string, patch: Partial<NurtureRow>): Promise<void>;
  abstract due(now: Date, limit: number): Promise<NurtureRow[]>;
  abstract byId(id: string): Promise<NurtureRow | null>;
  /** Latest sequence for a site's lead ref (reissue/dedupe). */
  abstract latestForLead(site: string, leadRef: string): Promise<NurtureRow | null>;
  abstract byStripeSession(sessionId: string): Promise<NurtureRow | null>;
  abstract countsByStatus(site?: string): Promise<Record<string, number>>;
  /** Append a funnel event. Never throws — instrumentation must not break the flow. */
  abstract insertEvent(ev: FunnelEvent): Promise<void>;
  /** Funnel rollup: hits + distinct sequences per event name since `since`. */
  abstract eventCounts(
    site: string,
    since: Date,
  ): Promise<{ event: string; hits: number; seqs: number }[]>;
}

@Injectable()
export class TypeOrmCloseFlowStore extends CloseFlowStore {
  constructor(
    @InjectRepository(NurtureSequence)
    private readonly repo: Repository<NurtureSequence>,
    @InjectRepository(CloseFlowEvent)
    private readonly events: Repository<CloseFlowEvent>,
  ) {
    super();
  }

  private toRow(e: NurtureSequence): NurtureRow {
    return e as unknown as NurtureRow;
  }

  async insert(row: Partial<NurtureRow>): Promise<NurtureRow> {
    const saved = await this.repo.save(this.repo.create(row as Partial<NurtureSequence>));
    return this.toRow(saved);
  }

  async update(id: string, patch: Partial<NurtureRow>): Promise<void> {
    await this.repo.update(id, patch as Partial<NurtureSequence>);
  }

  async due(now: Date, limit: number): Promise<NurtureRow[]> {
    const rows = await this.repo
      .createQueryBuilder('n')
      .where('n.status = :s', { s: 'active' satisfies SequenceStatus })
      .andWhere('n.next_send_at IS NOT NULL AND n.next_send_at <= :now', { now })
      .orderBy('n.next_send_at', 'ASC')
      .limit(limit)
      .getMany();
    return rows.map((r) => this.toRow(r));
  }

  async byId(id: string): Promise<NurtureRow | null> {
    const row = await this.repo.findOne({ where: { id } });
    return row ? this.toRow(row) : null;
  }

  async latestForLead(site: string, leadRef: string): Promise<NurtureRow | null> {
    const row = await this.repo.findOne({
      where: { site, leadRef },
      order: { createdAt: 'DESC' },
    });
    return row ? this.toRow(row) : null;
  }

  async byStripeSession(sessionId: string): Promise<NurtureRow | null> {
    const row = await this.repo.findOne({ where: { stripeSessionId: sessionId } });
    return row ? this.toRow(row) : null;
  }

  async countsByStatus(site?: string): Promise<Record<string, number>> {
    const qb = this.repo
      .createQueryBuilder('n')
      .select('n.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('n.status');
    if (site) qb.where('n.site = :site', { site });
    const rows: { status: string; count: string }[] = await qb.getRawMany();
    return Object.fromEntries(rows.map((r) => [r.status, Number(r.count)]));
  }

  async insertEvent(ev: FunnelEvent): Promise<void> {
    try {
      await this.events.save(this.events.create(ev));
    } catch {
      /* instrumentation must never break the money path */
    }
  }

  async eventCounts(
    site: string,
    since: Date,
  ): Promise<{ event: string; hits: number; seqs: number }[]> {
    const rows: { event: string; hits: string; seqs: string }[] = await this.events
      .createQueryBuilder('e')
      .select('e.event', 'event')
      .addSelect('COUNT(*)', 'hits')
      .addSelect('COUNT(DISTINCT e.seq_id)', 'seqs')
      .where('e.site = :site AND e.created_at >= :since', { site, since })
      .groupBy('e.event')
      .getRawMany();
    return rows.map((r) => ({ event: r.event, hits: Number(r.hits), seqs: Number(r.seqs) }));
  }
}
