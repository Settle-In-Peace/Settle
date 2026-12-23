import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * VIP business lender-match phase 1: member tier flag, curated lender catalog,
 * business-purpose intake/attestation, outcome pipeline, disclosure archive,
 * and lender handoff click attribution through the existing card_clicks rail.
 * No lender rows are seeded — the catalog starts empty and owner/admin activation
 * is explicit.
 *
 * ORCHESTRATOR: registered in run-migration.ts.
 */
export class CreateVipFundingMatchTables1700000000092 implements MigrationInterface {
  name = 'CreateVipFundingMatchTables1700000000092';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "vip_tier" varchar(20)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_users_vip_tier" ON "users" ("vip_tier")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "funding_lenders" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(180) NOT NULL,
        "product_types" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "min_credit_score" integer,
        "min_time_in_business_months" integer,
        "min_monthly_revenue" integer,
        "compensation_model" varchar(40) NOT NULL,
        "referral_link_pattern" text,
        "rep_contact" jsonb,
        "vetting_notes" text,
        "active" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_funding_lenders_active" ON "funding_lenders" ("active")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_funding_intakes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "legal_business_name" varchar(180) NOT NULL,
        "ein" varchar(20) NOT NULL,
        "entity_type" varchar(60) NOT NULL,
        "state" varchar(2) NOT NULL,
        "months_in_business" integer NOT NULL,
        "monthly_revenue_range" varchar(40) NOT NULL,
        "industry" varchar(100) NOT NULL,
        "has_business_bank_account" boolean NOT NULL,
        "business_address_type" varchar(20) NOT NULL,
        "amount_sought" integer NOT NULL,
        "use_of_funds" text NOT NULL,
        "existing_business_credit_lines" text,
        "business_purpose_attested_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "uq_business_funding_intakes_user" UNIQUE ("user_id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "funding_applications" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "lender_id" uuid NOT NULL,
        "user_lender_key" varchar(80) NOT NULL UNIQUE,
        "status" varchar(20) NOT NULL DEFAULT 'matched',
        "admin_notes" text,
        "matched_at" timestamp,
        "applied_at" timestamp,
        "approved_at" timestamp,
        "funded_at" timestamp,
        "declined_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_funding_applications_user" ON "funding_applications" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_funding_applications_lender" ON "funding_applications" ("lender_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_funding_applications_status" ON "funding_applications" ("status")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "funding_disclosure_acknowledgments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "lender_id" uuid NOT NULL,
        "disclosure_text" text NOT NULL,
        "disclosure_version" varchar(30) NOT NULL,
        "acknowledged_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_funding_disclosure_user_lender" ON "funding_disclosure_acknowledgments" ("user_id", "lender_id", "acknowledged_at")`);

    // Reuse the existing outbound-click attribution rail for funding handoffs.
    // Card-offer rows continue to use offerId; lender rows use lenderId and
    // kind='funding_application'.
    await queryRunner.query(`ALTER TABLE "card_clicks" ALTER COLUMN "offerId" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "card_clicks" ADD COLUMN IF NOT EXISTS "lenderId" uuid`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_card_clicks_lender" ON "card_clicks" ("lenderId")`);

    for (const table of [
      'funding_lenders',
      'business_funding_intakes',
      'funding_applications',
      'funding_disclosure_acknowledgments',
    ]) {
      await queryRunner.query(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "funding_disclosure_acknowledgments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "funding_applications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "business_funding_intakes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "funding_lenders"`);
    await queryRunner.query(`ALTER TABLE "card_clicks" DROP COLUMN IF EXISTS "lenderId"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "vip_tier"`);
  }
}
