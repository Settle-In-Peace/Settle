import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePartnerSubscriptions1700000000095 implements MigrationInterface {
  name = 'CreatePartnerSubscriptions1700000000095';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS partner_subscriptions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        status varchar(40) NOT NULL DEFAULT 'pending_checkout',
        stripe_subscription_id varchar(120),
        current_period_end timestamptz,
        subscribed_at timestamptz,
        canceled_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_partner_subscriptions_user
      ON partner_subscriptions (user_id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS partner_subscriptions`);
  }
}
