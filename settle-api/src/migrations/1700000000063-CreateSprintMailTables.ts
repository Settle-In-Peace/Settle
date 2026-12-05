import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSprintMailTables1700000000063 implements MigrationInterface {
  name = 'CreateSprintMailTables1700000000063';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'sprint_mail_orders_status_enum') THEN
          CREATE TYPE sprint_mail_orders_status_enum AS ENUM ('draft', 'paid', 'submitted', 'in_transit', 'delivered', 'failed');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'sprint_mail_letters_status_enum') THEN
          CREATE TYPE sprint_mail_letters_status_enum AS ENUM ('draft', 'paid', 'submitted', 'in_transit', 'delivered', 'failed');
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sprint_mail_orders" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "round_id" uuid NOT NULL,
        "status" sprint_mail_orders_status_enum NOT NULL DEFAULT 'draft',
        "letter_count" integer NOT NULL,
        "price_cents" integer NOT NULL,
        "cost_cents" integer,
        "currency" varchar(3) NOT NULL DEFAULT 'usd',
        "stripe_checkout_session_id" varchar(255) UNIQUE,
        "stripe_payment_intent_id" varchar(255),
        "paid_at" timestamp,
        "submitted_at" timestamp,
        "failure_reason" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_orders_user_id" ON "sprint_mail_orders" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_orders_round_id" ON "sprint_mail_orders" ("round_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_orders_status" ON "sprint_mail_orders" ("status")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sprint_mail_letters" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "round_id" uuid NOT NULL,
        "dispute_letter_id" uuid NOT NULL,
        "item_id" uuid,
        "status" sprint_mail_letters_status_enum NOT NULL DEFAULT 'draft',
        "recipient_label" varchar(255) NOT NULL,
        "recipient_address" jsonb NOT NULL,
        "sender_address" jsonb NOT NULL,
        "lob_letter_id" varchar(255) UNIQUE,
        "tracking_number" varchar(255),
        "tracking_url" varchar(500),
        "cost_cents" integer,
        "price_cents" integer NOT NULL,
        "tracking_events" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "failure_reason" text,
        "submitted_at" timestamp,
        "delivered_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_letters_order_id" ON "sprint_mail_letters" ("order_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_letters_user_id" ON "sprint_mail_letters" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_letters_round_id" ON "sprint_mail_letters" ("round_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_letters_dispute_letter_id" ON "sprint_mail_letters" ("dispute_letter_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_letters_status" ON "sprint_mail_letters" ("status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sprint_mail_letters_tracking_number" ON "sprint_mail_letters" ("tracking_number")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "sprint_mail_letters"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sprint_mail_orders"`);
    await queryRunner.query(`DROP TYPE IF EXISTS sprint_mail_letters_status_enum`);
    await queryRunner.query(`DROP TYPE IF EXISTS sprint_mail_orders_status_enum`);
  }
}
