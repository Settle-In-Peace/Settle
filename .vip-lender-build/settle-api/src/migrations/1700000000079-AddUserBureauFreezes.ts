import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add users.bureau_freezes — credit-bureau freeze state self-reported by the
 * consumer ({equifax, experian, transunion} booleans). Drives freeze-aware
 * lender matching: a lender observed pulling a frozen bureau means an
 * automatic denial unless the consumer thaws first — the practical detail
 * almost no one surfaces.
 */
export class AddUserBureauFreezes1700000000079 implements MigrationInterface {
  name = 'AddUserBureauFreezes1700000000079';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "bureau_freezes" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "bureau_freezes"`,
    );
  }
}
