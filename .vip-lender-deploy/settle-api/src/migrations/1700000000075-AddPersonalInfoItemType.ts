import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * dispute_items enum gains 'personal_info' — name/DOB/address/employer
 * corrections are independently disputable under FCRA §611, and cross-bureau
 * identity mismatches are how mixed files happen. Postgres enums can't
 * drop values, so down() is a no-op.
 */
export class AddPersonalInfoItemType1700000000075 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE dispute_items_item_type_enum ADD VALUE IF NOT EXISTS 'personal_info'`);
  }

  public async down(): Promise<void> {
    // Postgres enum values cannot be removed without recreating the type.
  }
}
