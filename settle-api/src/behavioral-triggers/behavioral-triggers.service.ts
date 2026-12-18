import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmailService } from '../email/email.service';
import {
  BehavioralEmailLog,
  BehavioralTriggerKind,
} from '../entities/behavioral-email-log.entity';
import { behavioralEmail } from './behavioral-triggers.templates';

const SWEEP_INTERVAL_MS = 60 * 60 * 1000; // hourly
const FIRST_SWEEP_DELAY_MS = 2 * 60 * 1000;
const MAX_SENDS_PER_TRIGGER_PER_SWEEP = 25;
export const MAX_ATTEMPTS = 3;

export const STALL_MIN_AGE_MS = 24 * 60 * 60 * 1000;
export const STALL_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const REENGAGEMENT_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
export const REENGAGEMENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const MILESTONE_RECENT_PARSE_MS = 12 * 60 * 60 * 1000;

/**
 * Test/probe accounts created by agent verification runs must never receive
 * behavioral email — dead domains hard-bounce and damage sender reputation
 * on the shared Resend rails. Covers example.com, any .invalid TLD,
 * disposable mailinator inboxes, and internal @settleinpeace.com probes
 * (real consumers never register with our own domain).
 */
export const TEST_ACCOUNT_EXCLUSION_SQL = `
  AND lower(u.email) NOT LIKE '%@example.com'
  AND lower(u.email) NOT LIKE '%.invalid'
  AND lower(u.email) NOT LIKE '%@mailinator.com'
  AND lower(u.email) NOT LIKE '%@settleinpeace.com'
  AND lower(u.email) NOT LIKE '%probe%@%'
`;

/**
 * Additional exact-email exclusions from BEHAVIORAL_EMAIL_EXCLUSIONS
 * (comma-separated, oracle .env) — internal/owner accounts that are real
 * registrations but must never receive behavioral marketing triggers.
 * Kept out of the committed constant so personal emails never enter git.
 */
export function internalAccountExclusionSql(): string {
  const raw = process.env.BEHAVIORAL_EMAIL_EXCLUSIONS || '';
  const emails = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@']+@[^\s@']+\.[^\s@']+$/.test(e));
  if (!emails.length) return '';
  const list = emails.map((e) => `'${e}'`).join(',');
  return `AND lower(u.email) NOT IN (${list})`;
}

/**
 * Pure eligibility input — mirrors what the sweep SQL computes per user.
 * Kept separate so the rules are unit-testable without a database.
 */
export interface EligibilityInput {
  registeredAt: Date;
  hasImport: boolean;
  hasSuccessfulParse: boolean;
  /** Most recent activity signal: activities rows and report imports combined. */
  lastActivityAt: Date | null;
  /** Created_at of the user's first successful parse, if any. */
  firstSuccessfulParseAt: Date | null;
  /** 'sent' log rows for this trigger (within the trailing 30d window for reengagement, all-time otherwise). */
  sentCount: number;
  /** All log rows for this trigger in the same counting window. */
  attemptCount: number;
}

/** Stall nudge: registered 24h–30d ago, never imported a report, never sent. */
export function stallNudgeEligible(u: EligibilityInput, now: Date): boolean {
  const age = now.getTime() - u.registeredAt.getTime();
  if (age < STALL_MIN_AGE_MS || age > STALL_MAX_AGE_MS) return false;
  if (u.hasImport) return false;
  if (u.sentCount > 0) return false;
  if (u.attemptCount >= MAX_ATTEMPTS) return false;
  return true;
}

/** Re-engagement: imported successfully, idle 7+ days, at most one send per 30 days. */
export function reengagementEligible(u: EligibilityInput, now: Date): boolean {
  if (!u.hasSuccessfulParse) return false;
  const reference = u.lastActivityAt ?? u.registeredAt;
  if (now.getTime() - reference.getTime() < REENGAGEMENT_IDLE_MS) return false;
  if (u.sentCount > 0) return false;
  if (u.attemptCount >= MAX_ATTEMPTS) return false;
  return true;
}

/** Milestone congrats: first successful parse within the last few hours, once ever. */
export function milestoneEligible(u: EligibilityInput, now: Date): boolean {
  if (!u.firstSuccessfulParseAt) return false;
  if (now.getTime() - u.firstSuccessfulParseAt.getTime() > MILESTONE_RECENT_PARSE_MS) return false;
  if (u.sentCount > 0) return false;
  if (u.attemptCount >= MAX_ATTEMPTS) return false;
  return true;
}

interface CandidateRow {
  id: string;
  email: string;
  firstName: string | null;
}

/**
 * Event-driven behavioral trigger emails. Hourly sweep, zero-dep scheduling
 * (same pattern as NurtureService/BillingService — no @nestjs/schedule cron).
 *
 * Fail-open everywhere: a failing trigger never breaks signup/import/etc.,
 * per-user send errors are isolated, and transient failures retry next sweep
 * (bounded to MAX_ATTEMPTS rows per user+trigger).
 *
 * Set BEHAVIORAL_TRIGGERS_DRY_RUN=true to compute eligibility and log what
 * would be sent without sending or writing send-log rows (verification mode).
 */
@Injectable()
export class BehavioralTriggersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BehavioralTriggersService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(BehavioralEmailLog)
    private readonly logs: Repository<BehavioralEmailLog>,
    private readonly email: EmailService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.sweep().catch((e) => this.logger.error('Behavioral trigger sweep failed', e));
    }, SWEEP_INTERVAL_MS);
    // First sweep shortly after boot — catch up on anything missed during downtime.
    setTimeout(
      () => void this.sweep().catch((e) => this.logger.error('Behavioral trigger sweep failed', e)),
      FIRST_SWEEP_DELAY_MS,
    );
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private get dryRun(): boolean {
    return process.env.BEHAVIORAL_TRIGGERS_DRY_RUN === 'true';
  }

  async sweep(): Promise<void> {
    for (const run of [this.scanStallNudge, this.scanReengagement, this.scanMilestone]) {
      try {
        await run.call(this);
      } catch (err) {
        this.logger.error(
          `Behavioral trigger scan ${run.name} failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  /** Stall nudge — registered 24h–30d ago, zero report imports, never sent. */
  async scanStallNudge(): Promise<number> {
    const rows: CandidateRow[] = await this.logs.manager.query(
      `SELECT u.id, u.email, u."firstName"
       FROM users u
       WHERE u.created_at <= now() - interval '24 hours'
         AND u.created_at >= now() - interval '30 days'
         AND u.deleted_at IS NULL
         AND coalesce(u.email_notifications, true) = true
         AND (u.role IS NULL OR u.role = 'customer')
         ${TEST_ACCOUNT_EXCLUSION_SQL}
         ${internalAccountExclusionSql()}
         AND NOT EXISTS (SELECT 1 FROM report_imports ri WHERE ri.user_id = u.id)
         AND NOT EXISTS (
           SELECT 1 FROM behavioral_email_logs l
           WHERE l.user_id = u.id AND l.trigger = 'stall_nudge' AND l.status = 'sent'
         )
         AND (SELECT count(*) FROM behavioral_email_logs l
              WHERE l.user_id = u.id AND l.trigger = 'stall_nudge') < $1
       ORDER BY u.created_at ASC
       LIMIT $2`,
      [MAX_ATTEMPTS, MAX_SENDS_PER_TRIGGER_PER_SWEEP],
    );
    return this.process('stall_nudge', rows);
  }

  /**
   * Re-engagement — has a successful parse but idle 7+ days. Activity signal:
   * latest of activities rows (login etc.) and report-import timestamps, which
   * are the durable interaction records this schema keeps. Once per 30 days.
   */
  async scanReengagement(): Promise<number> {
    const rows: CandidateRow[] = await this.logs.manager.query(
      `SELECT u.id, u.email, u."firstName"
       FROM users u
       WHERE u.deleted_at IS NULL
         AND coalesce(u.email_notifications, true) = true
         AND (u.role IS NULL OR u.role = 'customer')
         ${TEST_ACCOUNT_EXCLUSION_SQL}
         ${internalAccountExclusionSql()}
         AND EXISTS (
           SELECT 1 FROM report_imports ri
           WHERE ri.user_id = u.id AND ri.status IN ('parsed', 'confirmed')
         )
         AND coalesce((
           SELECT max(ts) FROM (
             SELECT max(a.created_at) AS ts FROM activities a WHERE a.user_id = u.id
             UNION ALL
             SELECT max(ri.created_at) FROM report_imports ri WHERE ri.user_id = u.id
           ) signals
         ), u.created_at) <= now() - interval '7 days'
         AND NOT EXISTS (
           SELECT 1 FROM behavioral_email_logs l
           WHERE l.user_id = u.id AND l.trigger = 'reengagement' AND l.status = 'sent'
             AND l.created_at >= now() - interval '30 days'
         )
         AND (SELECT count(*) FROM behavioral_email_logs l
              WHERE l.user_id = u.id AND l.trigger = 'reengagement'
                AND l.created_at >= now() - interval '30 days') < $1
       ORDER BY u.created_at ASC
       LIMIT $2`,
      [MAX_ATTEMPTS, MAX_SENDS_PER_TRIGGER_PER_SWEEP],
    );
    return this.process('reengagement', rows);
  }

  /** Milestone congrats — first successful parse within the trailing 12h, once ever. */
  async scanMilestone(): Promise<number> {
    const rows: CandidateRow[] = await this.logs.manager.query(
      `SELECT u.id, u.email, u."firstName"
       FROM users u
       WHERE u.deleted_at IS NULL
         AND coalesce(u.email_notifications, true) = true
         AND (u.role IS NULL OR u.role = 'customer')
         ${TEST_ACCOUNT_EXCLUSION_SQL}
         ${internalAccountExclusionSql()}
         AND EXISTS (
           SELECT 1 FROM report_imports ri
           WHERE ri.user_id = u.id AND ri.status IN ('parsed', 'confirmed')
             AND ri.created_at >= now() - interval '12 hours'
         )
         AND NOT EXISTS (
           SELECT 1 FROM behavioral_email_logs l
           WHERE l.user_id = u.id AND l.trigger = 'milestone_congrats' AND l.status = 'sent'
         )
         AND (SELECT count(*) FROM behavioral_email_logs l
              WHERE l.user_id = u.id AND l.trigger = 'milestone_congrats') < $1
       ORDER BY u.created_at ASC
       LIMIT $2`,
      [MAX_ATTEMPTS, MAX_SENDS_PER_TRIGGER_PER_SWEEP],
    );
    return this.process('milestone_congrats', rows);
  }

  /**
   * Shared batch runner: per-user isolation, send-log accounting, dry-run mode.
   * The log row is written only after the send resolves so a crash mid-send
   * cannot consume the once-ever budget (worst case: a retry next sweep).
   */
  private async process(trigger: BehavioralTriggerKind, rows: CandidateRow[]): Promise<number> {
    if (rows.length > 0) {
      this.logger.log(
        `${trigger}: ${rows.length} eligible user(s) this sweep${this.dryRun ? ' (dry-run — no sends)' : ''}`,
      );
    }
    let sent = 0;
    for (const row of rows) {
      try {
        if (!row.email) continue;
        const template = behavioralEmail(trigger, row.firstName);
        if (this.dryRun) {
          this.logger.log(`[DRY RUN] ${trigger} → ${row.email} | subject: ${template.subject}`);
          continue;
        }
        const ok = await this.email.sendPlainTextEmail(row.email, template.subject, template.text);
        await this.logs.insert({
          userId: row.id,
          trigger,
          status: ok ? 'sent' : 'failed',
          error: ok ? null : 'email service returned failure',
        });
        if (ok) sent += 1;
      } catch (err) {
        // Isolate per-user errors — one bad row must not stop the batch.
        this.logger.warn(
          `${trigger} failed for user ${row.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
        try {
          await this.logs.insert({
            userId: row.id,
            trigger,
            status: 'failed',
            error: err instanceof Error ? err.message : String(err),
          });
        } catch (logErr) {
          this.logger.warn(`send-log insert failed for user ${row.id}: ${logErr}`);
        }
      }
    }
    return sent;
  }
}
