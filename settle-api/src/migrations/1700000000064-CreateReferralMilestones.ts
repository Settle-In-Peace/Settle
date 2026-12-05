import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReferralMilestones1700000000064 implements MigrationInterface {
  name = 'CreateReferralMilestones1700000000064';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE referral_partners_vertical_enum ADD VALUE IF NOT EXISTS 'loan_officer'
    `);
    await queryRunner.query(`
      ALTER TYPE referral_partners_vertical_enum ADD VALUE IF NOT EXISTS 'tax_prep'
    `);
    await queryRunner.query(`
      ALTER TABLE "referrals"
      ADD COLUMN IF NOT EXISTS "consent_granted_at" timestamp,
      ADD COLUMN IF NOT EXISTS "consent_revoked_at" timestamp,
      ADD COLUMN IF NOT EXISTS "consent_updated_at" timestamp
    `);
    // Legacy referral landing copy defaulted the sharing checkbox on, so those
    // rows are not reliable affirmative consent under the boomerang design.
    // Fail closed: existing consumers must re-opt in (settings or referral flow).
    await queryRunner.query(`
      UPDATE "referrals"
      SET "consent_to_share" = false,
          "consent_revoked_at" = COALESCE("consent_revoked_at", now()),
          "consent_updated_at" = COALESCE("consent_updated_at", now())
      WHERE "consent_to_share" = true
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'referral_milestones_type_enum') THEN
          CREATE TYPE referral_milestones_type_enum AS ENUM (
            'report_imported',
            'monitoring_enrolled',
            'dispute_round_sent',
            'dispute_round_completed',
            'items_deleted'
          );
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "referral_milestones" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "partner_id" uuid NOT NULL,
        "referral_id" uuid NOT NULL,
        "type" referral_milestones_type_enum NOT NULL,
        "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referral_milestones_user_id" ON "referral_milestones" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referral_milestones_partner_id" ON "referral_milestones" ("partner_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referral_milestones_referral_id" ON "referral_milestones" ("referral_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referral_milestones_created_at" ON "referral_milestones" ("created_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "referral_milestones"`);
    await queryRunner.query(`DROP TYPE IF EXISTS referral_milestones_type_enum`);
    await queryRunner.query(`
      ALTER TABLE "referrals"
      DROP COLUMN IF EXISTS "consent_granted_at",
      DROP COLUMN IF EXISTS "consent_revoked_at",
      DROP COLUMN IF EXISTS "consent_updated_at"
    `);
    // PostgreSQL enum values cannot be dropped safely in a transactional down migration.
  }
}
