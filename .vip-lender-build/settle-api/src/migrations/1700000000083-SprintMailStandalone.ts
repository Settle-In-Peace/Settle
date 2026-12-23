import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Decouples Sprint Mail from dispute rounds: round/letter references become
 * nullable so standalone letters (specialty-bureau disputes, disclosure
 * requests, furnisher-directed mail) can be sent certified without a round.
 * Standalone letters snapshot their content into sprint_mail_letters.letter_body
 * since no dispute_letters row exists for them.
 */
export class SprintMailStandalone1700000000083 implements MigrationInterface {
  name = 'SprintMailStandalone1700000000083';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE sprint_mail_orders ALTER COLUMN round_id DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE sprint_mail_orders ADD COLUMN IF NOT EXISTS source_type varchar(40) NOT NULL DEFAULT 'dispute_round'`);
    await queryRunner.query(`ALTER TABLE sprint_mail_letters ALTER COLUMN round_id DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE sprint_mail_letters ALTER COLUMN dispute_letter_id DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE sprint_mail_letters ADD COLUMN IF NOT EXISTS letter_body text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM sprint_mail_letters WHERE round_id IS NULL OR dispute_letter_id IS NULL`);
    await queryRunner.query(`DELETE FROM sprint_mail_orders WHERE round_id IS NULL`);
    await queryRunner.query(`ALTER TABLE sprint_mail_letters DROP COLUMN IF EXISTS letter_body`);
    await queryRunner.query(`ALTER TABLE sprint_mail_letters ALTER COLUMN dispute_letter_id SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE sprint_mail_letters ALTER COLUMN round_id SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE sprint_mail_orders DROP COLUMN IF EXISTS source_type`);
    await queryRunner.query(`ALTER TABLE sprint_mail_orders ALTER COLUMN round_id SET NOT NULL`);
  }
}
