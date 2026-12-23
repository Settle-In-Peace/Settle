import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Extend the existing esign audit table so it can host text-only signings —
 * specifically the consumer acknowledgment ("no-lawsuit gate").
 *
 * - signed_pdf / signed_pdf_sha256 become nullable: a text-only signing has
 *   no PDF artifact; the canonical signed text is stored in document_text.
 * - text_version tags which revision of the canonical text was signed, so a
 *   text change can require re-signing while old rows stay immutable.
 * - document_text stores the exact text the signer affirmed (transparency —
 *   the signer can view precisely what they signed, and auditors can re-hash
 *   it against document_sha256).
 *
 * Existing PDF rows are untouched; the generic /esign/sign flow is unchanged.
 */
export class AlterEsignForAcknowledgments1700000000066 implements MigrationInterface {
  name = 'AlterEsignForAcknowledgments1700000000066';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "esign_signatures" ALTER COLUMN "signed_pdf" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "esign_signatures" ALTER COLUMN "signed_pdf_sha256" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "esign_signatures" ADD COLUMN IF NOT EXISTS "text_version" varchar(40)`,
    );
    await queryRunner.query(
      `ALTER TABLE "esign_signatures" ADD COLUMN IF NOT EXISTS "document_text" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "esign_signatures" DROP COLUMN IF EXISTS "document_text"`,
    );
    await queryRunner.query(
      `ALTER TABLE "esign_signatures" DROP COLUMN IF EXISTS "text_version"`,
    );
    // NOTE: NOT NULL is not restored on signed_pdf / signed_pdf_sha256 in
    // down() — a text-only row may already exist and restoring the constraint
    // would fail. The columns keep their data either way.
  }
}
