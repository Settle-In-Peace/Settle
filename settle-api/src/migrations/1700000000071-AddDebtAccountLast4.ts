import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * debts.account_last4 — account identity for import dedupe. Creditor-name-only
 * matching collapsed genuinely distinct same-furnisher accounts and let exact
 * duplicates through; the last-4 is the separating key.
 */
export class AddDebtAccountLast41700000000071 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE debts ADD COLUMN IF NOT EXISTS account_last4 varchar(4)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE debts DROP COLUMN IF EXISTS account_last4`);
  }
}
