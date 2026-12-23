import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * dispute_items priority scoring — SI ranks the inventory so users dispute
 * the strongest, highest-impact items first instead of shotgun-mailing
 * everything (which bureaus can dismiss as frivolous). Score is rule-based
 * and explainable; rationale is a plain-language line shown in the UI.
 */
export class AddDisputeItemPriority1700000000072 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE dispute_items ADD COLUMN IF NOT EXISTS priority_score int`);
    await queryRunner.query(`ALTER TABLE dispute_items ADD COLUMN IF NOT EXISTS priority_tier varchar(10)`);
    await queryRunner.query(`ALTER TABLE dispute_items ADD COLUMN IF NOT EXISTS priority_rationale varchar(255)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE dispute_items DROP COLUMN IF EXISTS priority_rationale`);
    await queryRunner.query(`ALTER TABLE dispute_items DROP COLUMN IF EXISTS priority_tier`);
    await queryRunner.query(`ALTER TABLE dispute_items DROP COLUMN IF EXISTS priority_score`);
  }
}
