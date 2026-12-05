import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSmsAlertTables1700000000065 implements MigrationInterface {
  name = 'CreateSmsAlertTables1700000000065';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sms_alert_subscriptions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "stripe_subscription_id" varchar(255),
        "status" varchar(30) NOT NULL DEFAULT 'pending_checkout',
        "phone" varchar(20) NOT NULL,
        "consent_at" timestamp,
        "consent_ip" varchar(80),
        "consent_text" text,
        "alerts_enabled" boolean NOT NULL DEFAULT false,
        "opted_out_at" timestamp,
        "opt_out_keyword" varchar(40),
        "billing_review_needed" boolean NOT NULL DEFAULT false,
        "started_at" timestamp,
        "canceled_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_sms_alert_subscriptions_user_id" UNIQUE ("user_id")
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sms_alert_subscriptions_user_id" ON "sms_alert_subscriptions" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sms_alert_subscriptions_stripe_id" ON "sms_alert_subscriptions" ("stripe_subscription_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sms_alert_subscriptions_status" ON "sms_alert_subscriptions" ("status")`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sms_alert_logs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "type" varchar(40) NOT NULL,
        "dedupe_key" varchar(255) NOT NULL,
        "sent_at" timestamp,
        "telnyx_message_id" varchar(255),
        "status" varchar(20) NOT NULL DEFAULT 'sending',
        "error" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_sms_alert_logs_dedupe_key" UNIQUE ("dedupe_key")
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sms_alert_logs_user_id" ON "sms_alert_logs" ("user_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sms_alert_logs_type" ON "sms_alert_logs" ("type")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sms_alert_logs_sent_at" ON "sms_alert_logs" ("sent_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "sms_alert_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sms_alert_subscriptions"`);
  }
}
