import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds `enrollment_state` jsonb to credit_monitor_enrollments — server-side
 * store for the vendor enrollment lifecycle (correlationId, subjectIdentifier,
 * planId, step) so the consumer wizard never has to hold those identifiers
 * and a page reload mid-flow can resume. Contains no PII beyond the vendor
 * correlation identifiers.
 */
export class AddEnrollmentState1700000000060 implements MigrationInterface {
  name = 'AddEnrollmentState1700000000060';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "credit_monitor_enrollments"
      ADD COLUMN IF NOT EXISTS "enrollment_state" jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "credit_monitor_enrollments"
      DROP COLUMN IF EXISTS "enrollment_state"
    `);
  }
}
