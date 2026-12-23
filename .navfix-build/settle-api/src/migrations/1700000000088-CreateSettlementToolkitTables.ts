import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Consumer-directed settlement toolkit: offer letters drafted in the
 * consumer's own name, plus a consumer-managed negotiation tracker
 * (status + event log) per tracked debt.
 */
export class CreateSettlementToolkitTables1700000000088 implements MigrationInterface {
  name = 'CreateSettlementToolkitTables1700000000088';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "settlement_letters" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "debt_id" uuid NOT NULL,
        "variant" varchar(30) NOT NULL,
        "structure" varchar(30) NOT NULL,
        "offer_percent" numeric(5,2) NOT NULL,
        "offer_amount" numeric(12,2) NOT NULL,
        "payment_plan_months" integer,
        "recipient_label" varchar(255),
        "body" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_settlement_letters_user_id" ON "settlement_letters" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_settlement_letters_debt_id" ON "settlement_letters" ("debt_id")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "settlement_negotiations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "debt_id" uuid NOT NULL,
        "status" varchar(40) NOT NULL DEFAULT 'not_started',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_settlement_negotiations_user_debt" ON "settlement_negotiations" ("user_id", "debt_id")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "settlement_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "negotiation_id" uuid NOT NULL,
        "kind" varchar(30) NOT NULL,
        "amount" numeric(12,2),
        "percent" numeric(5,2),
        "channel" varchar(40),
        "notes" text,
        "event_date" date NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_settlement_events_user_id" ON "settlement_events" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_settlement_events_negotiation_id" ON "settlement_events" ("negotiation_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "settlement_events"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "settlement_negotiations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "settlement_letters"`);
  }
}
