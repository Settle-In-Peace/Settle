import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * City-exclusive waitlist: when a firm's desired city is taken, they can
 * register interest. On lapse (cancellation/expiry) the first waiting firm
 * is notified — demand capture + price signal, never a lead meter.
 *
 * ORCHESTRATOR: registered in run-migration.ts.
 */
export class CreateExclusiveWaitlist1700000000093 implements MigrationInterface {
  name = 'CreateExclusiveWaitlist1700000000093';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "directory_exclusive_waitlist" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "provider_id" uuid NOT NULL,
        "email" varchar(254) NOT NULL,
        "city" varchar(120) NOT NULL,
        "city_normalized" varchar(120) NOT NULL,
        "notified_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_excl_waitlist_city"
      ON "directory_exclusive_waitlist" ("city_normalized", "notified_at")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_excl_waitlist_provider_city"
      ON "directory_exclusive_waitlist" ("provider_id", "city_normalized")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "directory_exclusive_waitlist"`);
  }
}
