import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * B2B outreach prospects in the sales CRM.
 *
 * The sales pipeline already operates on the leads table, but that schema was
 * consumer-intake-shaped. These additive columns let partner-recruitment
 * prospects keep their real business identity, vertical, website, optional
 * public decision-maker name, and rep-code attribution without overloading
 * consumer debt fields or inventing consumer contact data.
 *
 * ORCHESTRATOR: registered in run-migration.ts.
 */
export class AddOutreachLeadFields1700000000090 implements MigrationInterface {
  name = 'AddOutreachLeadFields1700000000090';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "leads"
      ADD COLUMN IF NOT EXISTS "company_name" varchar(180),
      ADD COLUMN IF NOT EXISTS "contact_name" varchar(160),
      ADD COLUMN IF NOT EXISTS "website" varchar(255),
      ADD COLUMN IF NOT EXISTS "vertical" varchar(50),
      ADD COLUMN IF NOT EXISTS "recruiting_rep_code" varchar(24)
    `);
    // B2B partner prospects are phone-first business records. They often do
    // not have a published email and consumer debt amount is meaningless, so
    // those legacy consumer-intake columns must permit NULL rather than forcing
    // fabricated placeholder values.
    await queryRunner.query(`ALTER TABLE "leads" ALTER COLUMN "email" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "leads" ALTER COLUMN "totalDebt" DROP NOT NULL`);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_leads_outreach_source_status"
      ON "leads" ("source", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_leads_vertical"
      ON "leads" ("vertical")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_leads_recruiting_rep_code"
      ON "leads" ("recruiting_rep_code")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_leads_recruiting_rep_code"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_leads_vertical"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_leads_outreach_source_status"`);
    await queryRunner.query(`
      ALTER TABLE "leads"
      DROP COLUMN IF EXISTS "recruiting_rep_code",
      DROP COLUMN IF EXISTS "vertical",
      DROP COLUMN IF EXISTS "website",
      DROP COLUMN IF EXISTS "contact_name",
      DROP COLUMN IF EXISTS "company_name"
    `);
  }
}
