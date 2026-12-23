import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Security remediation — Supabase advisor `rls_disabled_in_public` (CRITICAL).
 *
 * Same pattern as EnableRLSPublicTables1700000000059. These public-schema
 * tables (dispute, sms-alert, sprint-mail, referral-milestone) are owned and
 * accessed exclusively by the settle-api backend via the `postgres` role,
 * which bypasses RLS by default (FORCE ROW LEVEL SECURITY is NOT set). No
 * policies are created: this denies all access via the Supabase
 * anon/authenticated PostgREST roles — correct, since nothing uses the
 * Supabase anon key against these tables.
 *
 * NOTE: This migration was applied manually to production on 2026-12-08
 * ahead of this commit (urgent security fix). Re-running is harmless:
 * ENABLE ROW LEVEL SECURITY is idempotent.
 */
export class EnableRLSComplianceTables1700000000067 implements MigrationInterface {
  name = 'EnableRLSComplianceTables1700000000067';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'dispute_items',
      'dispute_letters',
      'dispute_rounds',
      'referral_milestones',
      'sms_alert_logs',
      'sms_alert_subscriptions',
      'sprint_mail_letters',
      'sprint_mail_orders',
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
