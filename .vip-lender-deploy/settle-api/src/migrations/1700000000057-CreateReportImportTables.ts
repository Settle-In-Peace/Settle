import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReportImportTables1700000000057 implements MigrationInterface {
  name = 'CreateReportImportTables1700000000057';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'report_imports_status_enum') THEN
          CREATE TYPE report_imports_status_enum AS ENUM ('parsed', 'confirmed', 'failed');
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "report_imports" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "bureau" varchar(50) NOT NULL DEFAULT 'unknown',
        "status" report_imports_status_enum NOT NULL DEFAULT 'parsed',
        "tradelines" jsonb NOT NULL,
        "source_chars" integer NOT NULL,
        "error" text,
        "confirmed_at" timestamp,
        "confirm_result" jsonb,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_report_imports_user_id" ON "report_imports" ("user_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "report_imports"`);
    await queryRunner.query(`DROP TYPE IF EXISTS report_imports_status_enum`);
  }
}
