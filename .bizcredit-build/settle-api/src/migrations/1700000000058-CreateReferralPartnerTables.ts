import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReferralPartnerTables1700000000058 implements MigrationInterface {
  name = 'CreateReferralPartnerTables1700000000058';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'referral_partners_vertical_enum') THEN
          CREATE TYPE referral_partners_vertical_enum AS ENUM (
            'auto_dealer', 'real_estate', 'mortgage', 'attorney', 'landlord',
            'lender', 'insurance', 'home_improvement', 'credit_union', 'other'
          );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'referrals_status_enum') THEN
          CREATE TYPE referrals_status_enum AS ENUM (
            'registered', 'debts_tracked', 'letters_sent', 'credit_ready'
          );
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "referral_partners" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "business_name" varchar(160) NOT NULL,
        "vertical" referral_partners_vertical_enum NOT NULL DEFAULT 'other',
        "contact_name" varchar(120),
        "website" varchar(200),
        "city" varchar(80),
        "state" varchar(40),
        "referral_code" varchar(24) NOT NULL UNIQUE,
        "status" varchar(30) NOT NULL DEFAULT 'active',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "referrals" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "partner_id" uuid NOT NULL,
        "consumer_user_id" uuid NOT NULL,
        "consent_to_share" boolean NOT NULL DEFAULT false,
        "consumer_first_name" varchar(60),
        "status" referrals_status_enum NOT NULL DEFAULT 'registered',
        "milestones" jsonb,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referral_partners_user_id" ON "referral_partners" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referral_partners_code" ON "referral_partners" ("referral_code")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referrals_partner_id" ON "referrals" ("partner_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_referrals_consumer_user_id" ON "referrals" ("consumer_user_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "referrals"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "referral_partners"`);
    await queryRunner.query(`DROP TYPE IF EXISTS referrals_status_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS referral_partners_vertical_enum`);
  }
}
