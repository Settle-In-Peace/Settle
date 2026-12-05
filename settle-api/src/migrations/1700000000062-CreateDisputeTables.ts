import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDisputeTables1700000000062 implements MigrationInterface {
  name = 'CreateDisputeTables1700000000062';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dispute_items_item_type_enum') THEN
          CREATE TYPE dispute_items_item_type_enum AS ENUM ('collection', 'chargeoff', 'late_payment', 'public_record', 'medical', 'inquiry', 'other');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dispute_items_status_enum') THEN
          CREATE TYPE dispute_items_status_enum AS ENUM ('identified', 'letter_ready', 'mailed', 'investigating', 'resolved_deleted', 'resolved_verified', 'resolved_updated', 'no_response');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dispute_items_strategy_enum') THEN
          CREATE TYPE dispute_items_strategy_enum AS ENUM ('factual_dispute', 'goodwill', 'pay_for_delete');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dispute_rounds_status_enum') THEN
          CREATE TYPE dispute_rounds_status_enum AS ENUM ('draft', 'sent', 'completed');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dispute_letters_letter_type_enum') THEN
          CREATE TYPE dispute_letters_letter_type_enum AS ENUM ('fcra611', 'mov', 'escalation', 'goodwill', 'pay_for_delete');
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dispute_items" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "furnisher_name" varchar(255) NOT NULL,
        "account_last4" varchar(4),
        "item_type" dispute_items_item_type_enum NOT NULL,
        "bureaus" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "balance" numeric(12,2),
        "date_reported" date,
        "date_opened" date,
        "last_payment_date" date,
        "status" dispute_items_status_enum NOT NULL DEFAULT 'identified',
        "strategy" dispute_items_strategy_enum NOT NULL DEFAULT 'factual_dispute',
        "reason_codes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "si_explanation" text,
        "notes" text,
        "source_import_id" uuid,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_items_user_id" ON "dispute_items" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_items_status" ON "dispute_items" ("status")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dispute_rounds" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "round_number" integer NOT NULL,
        "status" dispute_rounds_status_enum NOT NULL DEFAULT 'draft',
        "sent_at" timestamp,
        "response_deadline" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_rounds_user_id" ON "dispute_rounds" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_rounds_deadline" ON "dispute_rounds" ("response_deadline")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dispute_letters" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "item_id" uuid NOT NULL,
        "round_id" uuid NOT NULL,
        "bureau" varchar(30),
        "letter_type" dispute_letters_letter_type_enum NOT NULL,
        "body" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_letters_user_id" ON "dispute_letters" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_letters_item_id" ON "dispute_letters" ("item_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_dispute_letters_round_id" ON "dispute_letters" ("round_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "dispute_letters"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "dispute_rounds"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "dispute_items"`);
    await queryRunner.query(`DROP TYPE IF EXISTS dispute_letters_letter_type_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS dispute_rounds_status_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS dispute_items_strategy_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS dispute_items_status_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS dispute_items_item_type_enum`);
  }
}
