import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * user_goals — stated credit-fixing intent (home purchase, auto, business
 * funding, ...) + timeline + state. Powers SI guidance tailoring first and
 * partner-lead routing second. partner_contact_consent is NEVER a service
 * condition (TCPA) and its granting is logged verbatim in crm_consent_logs.
 */
export class CreateUserGoals1700000000073 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_goals (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id uuid NOT NULL,
        goal varchar(40) NOT NULL,
        timeline varchar(20),
        state varchar(2),
        partner_contact_consent boolean NOT NULL DEFAULT false,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_user_goals_user ON user_goals (user_id)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS user_goals`);
  }
}
