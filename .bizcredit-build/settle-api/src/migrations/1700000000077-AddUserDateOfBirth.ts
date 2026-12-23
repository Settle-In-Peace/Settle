import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add users.date_of_birth — bureau dispute letters require the consumer's DOB
 * for identity matching. Until now it lived only in per-packet form state and
 * (sometimes) the imported report's personal-info section, so users re-typed
 * it constantly. Persisting it on the profile lets the packet generator and
 * enrollment flows prefill it once, forever.
 */
export class AddUserDateOfBirth1700000000077 implements MigrationInterface {
  name = 'AddUserDateOfBirth1700000000077';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "date_of_birth" date`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "date_of_birth"`,
    );
  }
}
