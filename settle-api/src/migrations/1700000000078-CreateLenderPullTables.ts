import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * lender_pull_observations — anonymized, aggregate-only records of which
 * bureau a lender pulled, derived from hard inquiries found in imported
 * credit reports (ground truth), published community research (seed), and
 * user feedback. Deliberately carries NO user id: rows are statistics,
 * never drill-down-able to a person. Powers the public bureau-pull lookup
 * and the personalized lender-matching features.
 */
export class CreateLenderPullTables1700000000078 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS lender_pull_observations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        creditor_raw varchar(255) NOT NULL,
        creditor_key varchar(120) NOT NULL,
        bureau varchar(20) NOT NULL,
        state varchar(2),
        inquiry_date date,
        source varchar(30) NOT NULL,
        provenance_hash varchar(64),
        confidence varchar(10) NOT NULL DEFAULT 'low',
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_lpo_creditor_state ON lender_pull_observations (creditor_key, state)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_lpo_creditor_bureau ON lender_pull_observations (creditor_key, bureau)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_lpo_source ON lender_pull_observations (source)`);
    // Dedupe guard: provenance hash = sha256(importId|creditor|bureau|date) —
    // reprocessing the same import can never double-count, while distinct
    // consumers with identical inquiry facts still count separately.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_lpo_provenance
      ON lender_pull_observations (provenance_hash)
      WHERE provenance_hash IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS lender_pull_observations`);
  }
}
