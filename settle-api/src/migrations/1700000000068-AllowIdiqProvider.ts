import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Allow 'idiq' as a credit_monitor_enrollments provider — the hosted
 * IdentityIQ enrollment path stores provider='idiq' on the row.
 *
 * NOTE: applied manually to production 2026-12-10 ahead of this commit
 * (the hosted-start endpoint 500s without it). Re-running is harmless.
 */
export class AllowIdiqProvider1700000000068 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE credit_monitor_enrollments DROP CONSTRAINT IF EXISTS credit_monitor_enrollments_provider_check`,
    );
    await queryRunner.query(
      `ALTER TABLE credit_monitor_enrollments ADD CONSTRAINT credit_monitor_enrollments_provider_check CHECK (((provider)::text = ANY ((ARRAY['mfsn'::character varying, 'smartcredit'::character varying, 'idiq'::character varying])::text[])))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE credit_monitor_enrollments DROP CONSTRAINT IF EXISTS credit_monitor_enrollments_provider_check`,
    );
    await queryRunner.query(
      `ALTER TABLE credit_monitor_enrollments ADD CONSTRAINT credit_monitor_enrollments_provider_check CHECK (((provider)::text = ANY ((ARRAY['mfsn'::character varying, 'smartcredit'::character varying])::text[])))`,
    );
  }
}
