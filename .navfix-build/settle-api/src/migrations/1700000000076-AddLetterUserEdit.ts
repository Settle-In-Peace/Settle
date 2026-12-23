import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Consumer letter edits — the print-packet checklist tells consumers to edit
 * anything inaccurate, and this records that they did: `user_edited` is the
 * audit signal that the letter text is consumer-reviewed rather than raw
 * software output, `edited_at` the most recent edit. Nullable/defaults keep
 * existing rows valid.
 */
export class AddLetterUserEdit1700000000076 implements MigrationInterface {
  name = 'AddLetterUserEdit1700000000076';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "dispute_letters" ADD COLUMN IF NOT EXISTS "user_edited" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "dispute_letters" ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMP NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "dispute_letters" DROP COLUMN IF EXISTS "user_edited"`);
    await queryRunner.query(`ALTER TABLE "dispute_letters" DROP COLUMN IF EXISTS "edited_at"`);
  }
}
