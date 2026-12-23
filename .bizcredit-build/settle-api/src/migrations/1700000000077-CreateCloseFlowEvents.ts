import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * close_flow_events — append-only funnel event log backing the $19
 * match-checkout abandonment instrumentation. Stages: intake →
 * checkout_issued → pay_clicked → checkout_returned | session_expired →
 * paid. varchar event name keeps new stages migration-free.
 */
export class CreateCloseFlowEvents1700000000077 implements MigrationInterface {
  name = 'CreateCloseFlowEvents1700000000077';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS close_flow_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        site varchar(32) NOT NULL,
        seq_id uuid,
        lead_ref varchar(128),
        event varchar(40) NOT NULL,
        meta jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_cfe_site ON close_flow_events (site)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_cfe_seq ON close_flow_events (seq_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_cfe_event ON close_flow_events (event)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_cfe_site_event ON close_flow_events (site, event, created_at)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS close_flow_events`);
  }
}
