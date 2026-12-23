import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateConsumerReferrals1700000000085 implements MigrationInterface {
  name = 'CreateConsumerReferrals1700000000085';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consumer_referral_codes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL UNIQUE,
        "referral_code" varchar(16) NOT NULL UNIQUE,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consumer_referral_codes_user_id" ON "consumer_referral_codes" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consumer_referral_codes_code" ON "consumer_referral_codes" ("referral_code")`);

    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'consumer_referrals_status_enum') THEN
          CREATE TYPE consumer_referrals_status_enum AS ENUM ('clicked', 'signed_up', 'activated');
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "consumer_referrals" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "referrer_user_id" uuid NOT NULL,
        "referral_code" varchar(16) NOT NULL,
        "referred_user_id" uuid,
        "status" consumer_referrals_status_enum NOT NULL DEFAULT 'clicked',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "activated_at" timestamp
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consumer_referrals_referrer_user_id" ON "consumer_referrals" ("referrer_user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consumer_referrals_code" ON "consumer_referrals" ("referral_code")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_consumer_referrals_referred_user_id" ON "consumer_referrals" ("referred_user_id")`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_consumer_referrals_referred_user"
      ON "consumer_referrals" ("referred_user_id")
      WHERE "referred_user_id" IS NOT NULL
    `);

    // No PostgREST/anon access: API connects as owner and bypasses RLS.
    await queryRunner.query(`ALTER TABLE "consumer_referral_codes" ENABLE ROW LEVEL SECURITY`);
    await queryRunner.query(`ALTER TABLE "consumer_referrals" ENABLE ROW LEVEL SECURITY`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "consumer_referrals"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "consumer_referral_codes"`);
    await queryRunner.query(`DROP TYPE IF EXISTS consumer_referrals_status_enum`);
  }
}
