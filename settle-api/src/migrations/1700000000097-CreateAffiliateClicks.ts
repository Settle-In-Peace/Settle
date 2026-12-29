import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAffiliateClicks1700000000097 implements MigrationInterface {
  name = 'CreateAffiliateClicks1700000000097';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS affiliate_clicks (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        offer varchar(60) NOT NULL,
        click_id varchar(40) NOT NULL,
        referer varchar(500),
        user_agent varchar(300),
        landing_path varchar(200),
        created_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_offer ON affiliate_clicks(offer)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_click_id ON affiliate_clicks(click_id)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_affiliate_clicks_created_at ON affiliate_clicks(created_at)`);
    await queryRunner.query(`ALTER TABLE "affiliate_clicks" ENABLE ROW LEVEL SECURITY`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS affiliate_clicks`);
  }
}
