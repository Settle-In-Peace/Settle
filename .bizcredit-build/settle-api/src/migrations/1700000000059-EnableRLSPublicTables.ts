import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Security remediation — Supabase advisor `rls_disabled_in_public` (CRITICAL).
 *
 * These public-schema tables are owned and accessed exclusively by the
 * settle-api backend, which connects as the `postgres` role (table owner).
 * Table owners bypass RLS by default (FORCE ROW LEVEL SECURITY is NOT set),
 * so enabling RLS does not affect the API. No policies are created: this
 * denies all access via the Supabase anon/authenticated PostgREST roles,
 * which is correct because nothing in settle-web or any client uses the
 * Supabase anon key against these tables (verified 2026-12-03 — zero
 * supabase-js / PostgREST usage in the repo).
 *
 * NOTE: This migration was applied manually to production on 2026-12-03
 * ahead of this commit (urgent security fix). Re-running is harmless:
 * ENABLE ROW LEVEL SECURITY is idempotent — enabling it twice is a no-op.
 */
export class EnableRLSPublicTables1700000000059 implements MigrationInterface {
  name = 'EnableRLSPublicTables1700000000059';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'affiliate_conversions',
      'credit_monitor_alerts',
      'credit_monitor_enrollments',
      'credit_monitor_snapshots',
      'crm_communication_logs',
      'crm_consent_logs',
      'crm_dnc_list',
      'esign_signatures',
      'nurture_sequences',
      'nurture_subscribers',
      'org_members',
      'org_phone_numbers',
      'orgs',
      'referral_partners',
      'referrals',
      'report_imports',
      'review_asks',
      'seat_plans',
      'seat_usage',
      'seats',
      'skip_trace_lookups',
      'voice_calls',
      'webauthn_challenges',
      'webauthn_credentials',
    ];
    for (const table of tables) {
      await queryRunner.query(
        `ALTER TABLE IF EXISTS "${table}" ENABLE ROW LEVEL SECURITY`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Intentionally not reversing a security control. If a rollback is ever
    // truly required, run ALTER TABLE <name> DISABLE ROW LEVEL SECURITY
    // manually with a documented reason.
  }
}
