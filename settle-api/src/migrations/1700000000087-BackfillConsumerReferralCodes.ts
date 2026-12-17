import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Backfill personal refer-a-friend codes for every pre-launch account.
 * New signups get a code at registration (auth.service); this covers users
 * created before that hook existed. Mirrors the service's code shape:
 * 8 uppercase hex chars from a uuid, collision-retried via ON CONFLICT skip.
 */
export class BackfillConsumerReferralCodes1700000000087 implements MigrationInterface {
  name = 'BackfillConsumerReferralCodes1700000000087';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // One pass; 8-char space is large enough that collisions across the small
    // existing user base are vanishingly unlikely, and any rare clash is simply
    // skipped (that user mints their code lazily on first /referrals visit).
    await queryRunner.query(`
      INSERT INTO consumer_referral_codes (id, user_id, referral_code, created_at)
      SELECT
        gen_random_uuid(),
        u.id,
        UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 8)),
        now()
      FROM users u
      WHERE NOT EXISTS (
        SELECT 1 FROM consumer_referral_codes c WHERE c.user_id = u.id
      )
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove only rows this backfill could have created: users whose code row
    // was minted in this batch share the same created_at second. Safer: leave
    // rows in place — codes are harmless and idempotent.
    await queryRunner.query(`SELECT 1`);
  }
}
