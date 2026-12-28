import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Security remediation — Supabase advisor `rls_disabled_in_public` weekly
 * digest still firing as of 2026-12-22. Seven tables created by migrations
 * 0081–0095 shipped without RLS (the recurring gap: CreateTable migrations
 * don't enable RLS inline, so every new table is exposed until a reactive
 * pass catches it).
 *
 * Same precedent as EnableRLSDec16Tables1700000000080: settle-api connects
 * as the `postgres` role (table owner — bypasses RLS; FORCE not set), no
 * client uses the Supabase anon key (re-verified 2026-12-28 — zero
 * supabase-js/PostgREST usage in settle-web). No policies created: this
 * denies all anon/authenticated PostgREST access, which is correct.
 *
 * Tables: admin_impersonation_logs, behavioral_email_logs,
 * directory_exclusive_waitlist, partner_subscriptions, settlement_events,
 * settlement_letters, settlement_negotiations.
 *
 * NOTE: Applied manually to production on 2026-12-28 ahead of this commit
 * (urgent security fix — anon role had full CRUD grants on live settlement
 * data). ENABLE ROW LEVEL SECURITY is idempotent.
 */
export class EnableRLSDec28Tables1700000000096 implements MigrationInterface {
  name = 'EnableRLSDec28Tables1700000000096';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'admin_impersonation_logs',
      'behavioral_email_logs',
      'directory_exclusive_waitlist',
      'partner_subscriptions',
      'settlement_events',
      'settlement_letters',
      'settlement_negotiations',
    ];
    for (const table of tables) {
      await queryRunner.query(
        `ALTER TABLE IF EXISTS "${table}" ENABLE ROW LEVEL SECURITY`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Intentionally not reversing a security control.
  }
}
