import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * report_imports.bureau_data — pass-2 extraction output (scores, personal
 * info variants per bureau, inquiries, bureau summaries) powering the
 * MFSN-style tri-bureau comparison report UI.
 */
export class AddImportBureauData1700000000074 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE report_imports ADD COLUMN IF NOT EXISTS bureau_data jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE report_imports DROP COLUMN IF EXISTS bureau_data`);
  }
}
