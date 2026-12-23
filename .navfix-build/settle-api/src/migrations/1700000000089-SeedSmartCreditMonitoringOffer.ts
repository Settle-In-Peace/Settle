import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add the approved SmartCredit/ConsumerDirect affiliate offer to the same
 * data-driven offers table used by the credit-builder shelf. The canonical
 * customer-tracking URL was already live in the partner program (PID 57216);
 * this migration only moves the credit-dashboard shelf content into data.
 */
export class SeedSmartCreditMonitoringOffer1700000000089 implements MigrationInterface {
  name = 'SeedSmartCreditMonitoringOffer1700000000089';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO card_offers (
        issuer, "productName", type, network, "affiliateUrl", "payoutText",
        "bureauPull", secured, "creditTier", descriptor, active, "sortOrder"
      )
      SELECT
        'SmartCredit',
        'SmartCredit Credit Monitoring',
        'monitoring',
        'consumerdirect',
        'https://www.smartcredit.com/join/?pid=57216',
        'monthly commissions',
        'unknown',
        false,
        'any',
        'Credit monitoring, score tracking, and credit-management tools. The current Build-plan offer linked here is $29.99/month with no trial; confirm final pricing and cancellation terms on SmartCredit''s checkout.',
        true,
        5
      WHERE NOT EXISTS (
        SELECT 1 FROM card_offers
        WHERE issuer = 'SmartCredit' AND "productName" = 'SmartCredit Credit Monitoring'
      )
    `);

    // If a placeholder row was ever inserted manually before approval, converge
    // it to the verified live program values rather than leaving a hidden row.
    await queryRunner.query(`
      UPDATE card_offers SET
        type = 'monitoring',
        network = 'consumerdirect',
        "affiliateUrl" = 'https://www.smartcredit.com/join/?pid=57216',
        "payoutText" = 'monthly commissions',
        "creditTier" = 'any',
        descriptor = 'Credit monitoring, score tracking, and credit-management tools. The current Build-plan offer linked here is $29.99/month with no trial; confirm final pricing and cancellation terms on SmartCredit''s checkout.',
        active = true,
        "sortOrder" = 5,
        "updatedAt" = now()
      WHERE issuer = 'SmartCredit' AND "productName" = 'SmartCredit Credit Monitoring'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM card_offers
      WHERE issuer = 'SmartCredit' AND "productName" = 'SmartCredit Credit Monitoring'
    `);
  }
}
