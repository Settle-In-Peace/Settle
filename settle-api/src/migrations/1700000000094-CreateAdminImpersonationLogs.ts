import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Audit trail for admin support impersonation ("view as user"). Every
 * impersonation-token mint is recorded: which admin, which target user,
 * from where. Append-only by design — no update/delete endpoints exist.
 *
 * ORCHESTRATOR: registered in run-migration.ts.
 */
export class CreateAdminImpersonationLogs1700000000094 implements MigrationInterface {
  name = 'CreateAdminImpersonationLogs1700000000094';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "admin_impersonation_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "admin_user_id" uuid NOT NULL,
        "target_user_id" uuid NOT NULL,
        "ip_address" varchar(64),
        "user_agent" varchar(512),
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_impersonation_target"
      ON "admin_impersonation_logs" ("target_user_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "admin_impersonation_logs"`);
  }
}
