import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPartnerMilestoneEmailThrottle1700000000086 implements MigrationInterface {
  name = 'AddPartnerMilestoneEmailThrottle1700000000086';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "referral_partners"
      ADD COLUMN IF NOT EXISTS "last_milestone_email_at" timestamp
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "referral_partners"
      DROP COLUMN IF EXISTS "last_milestone_email_at"
    `);
  }
}
