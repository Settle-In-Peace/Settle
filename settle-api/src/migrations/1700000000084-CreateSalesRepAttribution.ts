import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSalesRepAttribution1700000000084 implements MigrationInterface {
  name = 'CreateSalesRepAttribution1700000000084';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "referral_partners"
      ADD COLUMN IF NOT EXISTS "recruiting_rep_code" varchar(24)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_referral_partners_recruiting_rep_code"
      ON "referral_partners" ("recruiting_rep_code")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sales_reps" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid,
        "email" varchar(255) NOT NULL,
        "rep_code" varchar(24) NOT NULL UNIQUE,
        "name" varchar(120) NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_reps_user_id" ON "sales_reps" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_reps_email" ON "sales_reps" ("email")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sales_reps_rep_code" ON "sales_reps" ("rep_code")`);

    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rep_commissions_type_enum') THEN
          CREATE TYPE rep_commissions_type_enum AS ENUM ('signup_bounty', 'subscription');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rep_commissions_status_enum') THEN
          CREATE TYPE rep_commissions_status_enum AS ENUM ('pending', 'approved', 'paid');
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "rep_commissions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "rep_id" uuid NOT NULL,
        "partner_id" uuid NOT NULL,
        "type" rep_commissions_type_enum NOT NULL,
        "amount_cents" integer NOT NULL DEFAULT 0,
        "status" rep_commissions_status_enum NOT NULL DEFAULT 'pending',
        "note" text,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_rep_commissions_rep_id" ON "rep_commissions" ("rep_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_rep_commissions_partner_id" ON "rep_commissions" ("partner_id")`);

    // Owner seed. user_id is linked when the owner login already exists; email
    // remains the durable self-service match until then.
    await queryRunner.query(`
      INSERT INTO "sales_reps" ("user_id", "email", "rep_code", "name", "active")
      VALUES ((SELECT "id" FROM "users" WHERE "email" = 'obdulr@gmail.com' LIMIT 1), 'obdulr@gmail.com', 'REID01', 'Obdul Reid', true)
      ON CONFLICT ("rep_code") DO UPDATE
      SET "email" = EXCLUDED."email",
          "name" = EXCLUDED."name",
          "active" = true
    `);

    // Supabase exposes public-schema tables to PostgREST roles unless RLS is
    // enabled. The API connects as the table owner and bypasses RLS; no anon
    // policies are created.
    await queryRunner.query(`ALTER TABLE "sales_reps" ENABLE ROW LEVEL SECURITY`);
    await queryRunner.query(`ALTER TABLE "rep_commissions" ENABLE ROW LEVEL SECURITY`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "rep_commissions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sales_reps"`);
    await queryRunner.query(`DROP TYPE IF EXISTS rep_commissions_status_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS rep_commissions_type_enum`);
    await queryRunner.query(`ALTER TABLE "referral_partners" DROP COLUMN IF EXISTS "recruiting_rep_code"`);
  }
}
