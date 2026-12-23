import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Card offers marketplace — multi-card "stack" feature. card_offers is the
 * catalog (affiliate-monetized programs only); card_stack_items is the user's
 * sequenced application queue (max 10); card_clicks logs outbound clicks for
 * attribution reconciliation against network postbacks.
 *
 * RLS enabled on all three per the 0067/0080 precedent — settle-api connects
 * as the owning role and bypasses it; PostgREST roles get nothing.
 */
export class CreateCardOfferTables1700000000081 implements MigrationInterface {
  name = 'CreateCardOfferTables1700000000081';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS card_offers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        issuer varchar NOT NULL,
        "productName" varchar NOT NULL,
        type varchar NOT NULL DEFAULT 'personal',
        network varchar NOT NULL,
        "affiliateUrl" text,
        "prequalUrl" text,
        "payoutText" varchar,
        "bureauPull" varchar NOT NULL DEFAULT 'unknown',
        secured boolean NOT NULL DEFAULT false,
        "annualFeeText" varchar,
        "creditTier" varchar NOT NULL DEFAULT 'any',
        descriptor varchar,
        active boolean NOT NULL DEFAULT true,
        "sortOrder" int NOT NULL DEFAULT 100,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS card_stack_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" varchar NOT NULL,
        "offerId" varchar NOT NULL,
        status varchar NOT NULL DEFAULT 'queued',
        position int NOT NULL DEFAULT 0,
        "plannedDate" date,
        "addedAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_card_stack_user_offer UNIQUE ("userId", "offerId")
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_card_stack_user ON card_stack_items ("userId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_card_stack_offer ON card_stack_items ("offerId")`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS card_clicks (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "offerId" varchar NOT NULL,
        "userId" varchar,
        kind varchar NOT NULL DEFAULT 'apply',
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_card_clicks_offer ON card_clicks ("offerId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_card_clicks_user ON card_clicks ("userId")`);

    // Launch catalog — affiliate-verified programs active; high-value card
    // programs seeded inactive until their network approvals/links land.
    await queryRunner.query(`
      INSERT INTO card_offers (issuer, "productName", type, network, "affiliateUrl", "payoutText", "bureauPull", secured, "creditTier", descriptor, active, "sortOrder") VALUES
      ('Infini', 'Infini Credit Building App', 'personal', 'impact', 'https://infiniapp.sjv.io/c/1208408/4039904/57902', '$10/install + 20%', 'unknown', false, 'rebuilding', 'Credit-building finance app — review current terms on the provider site before signing up', true, 10),
      ('Chime', 'Chime Secured Credit Builder Visa', 'personal', 'pending', NULL, NULL, 'unknown', true, 'rebuilding', 'Secured card with no credit check to apply per issuer marketing — verify current terms with issuer', false, 20),
      ('Self', 'Self Credit Builder Account + Secured Card', 'personal', 'pending', NULL, NULL, 'unknown', true, 'rebuilding', 'Credit-builder account that can unlock a secured card — verify current terms with issuer', false, 30),
      ('Kikoff', 'Kikoff Credit Account', 'personal', 'pending', NULL, NULL, 'unknown', false, 'rebuilding', 'Credit-building tradeline product — verify current terms with issuer', false, 40),
      ('Capital on Tap', 'Capital on Tap Business Credit Card', 'business', 'pending', NULL, NULL, 'unknown', false, 'any', 'Small-business credit card — verify current terms with issuer', false, 50),
      ('Nav', 'Nav Business Credit Marketplace', 'business', 'pending', NULL, NULL, 'unknown', false, 'any', 'Business credit marketplace and monitoring — verify current terms with provider', false, 60)
      ON CONFLICT DO NOTHING
    `);

    for (const t of ['card_offers', 'card_stack_items', 'card_clicks']) {
      await queryRunner.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS card_clicks`);
    await queryRunner.query(`DROP TABLE IF EXISTS card_stack_items`);
    await queryRunner.query(`DROP TABLE IF EXISTS card_offers`);
  }
}
