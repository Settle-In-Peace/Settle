import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Security remediation — Supabase advisor `rls_disabled_in_public` (CRITICAL,
 * weekly advisor email dated 2026-12-12).
 *
 * Same precedent as EnableRLSPublicTables1700000000059: these public-schema
 * tables are owned and accessed exclusively by settle-api, which connects as
 * the `postgres` role (table owner — bypasses RLS; FORCE is NOT set). No
 * policies are created: this denies all access via the Supabase
 * anon/authenticated PostgREST roles, which is correct because nothing in
 * settle-web or any client uses the Supabase anon key (re-verified
 * 2026-12-16 — still zero supabase-js / PostgREST usage in the repo).
 *
 * Covers the five tables created after the 0067 compliance RLS pass:
 *   069 correspondence, 070 dispute_pro_subscriptions, 073 user_goals,
 *   077 close_flow_events, 078 lender_pull_observations.
 *
 * NOTE: Applied manually to production on 2026-12-16 ahead of this commit
 * (urgent security fix). ENABLE ROW LEVEL SECURITY is idempotent — re-running
 * is a no-op.
 */
export class EnableRLSDec16Tables1700000000080 implements MigrationInterface {
  name = 'EnableRLSDec16Tables1700000000080';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'close_flow_events',
      'correspondence',
      'dispute_pro_subscriptions',
      'lender_pull_observations',
      'user_goals',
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
