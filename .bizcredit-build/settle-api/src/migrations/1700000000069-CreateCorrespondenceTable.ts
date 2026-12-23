import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Correspondence module — user-uploaded creditor/bureau/collector letters
 * with SI analysis. Privacy posture matches report-import: only
 * text-derived data is stored, never the image/PDF itself.
 * Idempotent — safe to re-run after manual production application.
 */
export class CreateCorrespondenceTable1700000000069 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS correspondence (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        type varchar(40) NOT NULL,
        sender varchar(255),
        sender_kind varchar(40) NOT NULL DEFAULT 'unknown',
        account_last4 varchar(4),
        amount_demanded numeric(12,2),
        deadline varchar(40),
        analysis jsonb NOT NULL,
        draft_response text,
        dispute_item_id uuid,
        source_chars int NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_correspondence_user ON correspondence (user_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_correspondence_dispute_item ON correspondence (dispute_item_id)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS correspondence`);
  }
}
