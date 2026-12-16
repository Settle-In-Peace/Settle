import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Specialty consumer reporting agency tracking — per-user freeze/disclosure/
 * dispute state for LexisNexis, ChexSystems, Innovis, SageStream, CoreLogic.
 * The bureau reference data itself is static in code (specialty-bureaus.catalog.ts).
 */
export class CreateSpecialtyBureauTables1700000000082 implements MigrationInterface {
  name = 'CreateSpecialtyBureauTables1700000000082';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_specialty_bureaus (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" varchar NOT NULL,
        bureau varchar NOT NULL,
        frozen boolean NOT NULL DEFAULT false,
        "disclosureRequestedAt" timestamptz,
        "disclosureReceivedAt" timestamptz,
        "disputeSentAt" timestamptz,
        notes varchar,
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_user_specialty_bureau UNIQUE ("userId", bureau)
      )
    `);
    await queryRunner.query(`ALTER TABLE user_specialty_bureaus ENABLE ROW LEVEL SECURITY`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS user_specialty_bureaus`);
  }
}
