import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Send log for event-driven behavioral trigger emails (stall nudge,
 * re-engagement, milestone congrats). Append-only: one row per send attempt.
 * The behavioral-triggers sweep enforces once-ever / once-per-30-days and
 * bounded retries by querying this table before sending.
 *
 * ORCHESTRATOR: registered in run-migration.ts.
 */
export class CreateBehavioralEmailLogs1700000000091 implements MigrationInterface {
  name = 'CreateBehavioralEmailLogs1700000000091';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "behavioral_email_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "trigger" varchar(40) NOT NULL,
        "status" varchar(20) NOT NULL,
        "error" text,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_behavioral_email_logs_user_trigger"
      ON "behavioral_email_logs" ("user_id", "trigger")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_behavioral_email_logs_created_at"
      ON "behavioral_email_logs" ("created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "behavioral_email_logs"`);
  }
}
