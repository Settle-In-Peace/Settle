import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPhoneVerifiedAt1700000000061 implements MigrationInterface {
  name = 'AddPhoneVerifiedAt1700000000061';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "phone_verified_at" timestamp
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN IF EXISTS "phone_verified_at"
    `);
  }
}
