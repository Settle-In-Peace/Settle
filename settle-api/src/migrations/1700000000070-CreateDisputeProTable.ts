import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dispute Pro — flat monthly software subscription table. Round-1 self-print
 * disputes stay free; Pro unlocks round 2+ escalation letters and unlimited
 * correspondence analysis. No outcome-contingent fees.
 */
export class CreateDisputeProTable1700000000070 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS dispute_pro_subscriptions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        status varchar(40) NOT NULL DEFAULT 'pending_checkout',
        stripe_subscription_id varchar(120),
        subscribed_at timestamptz,
        canceled_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_dispute_pro_user ON dispute_pro_subscriptions (user_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_dispute_pro_stripe_sub ON dispute_pro_subscriptions (stripe_subscription_id)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS dispute_pro_subscriptions`);
  }
}
