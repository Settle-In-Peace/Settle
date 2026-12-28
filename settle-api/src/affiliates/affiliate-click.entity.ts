import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * affiliate_clicks — one row per outbound click through /out/<offer>.
 * This is the missing first link of the attribution chain: conversions
 * arrive via network postback (affiliate_conversions) echoing our
 * click_id; without this table nothing joins and volume is invisible.
 *
 * No PII beyond referer/UA — no IPs, no user ids. Write-only ingest
 * (public but strictly validated); reads are admin-only.
 */
@Entity('affiliate_clicks')
export class AffiliateClick {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Offer slug from the /out route, e.g. 'curadebt', 'community-tax'. */
  @Column({ length: 60 })
  @Index()
  offer: string;

  /** The click/sub id we generated and (where supported) appended to the
   *  partner URL — echoed back by the network on conversion postback. */
  @Column({ name: 'click_id', length: 40 })
  @Index()
  clickId: string;

  @Column({ length: 500, nullable: true })
  referer?: string;

  @Column({ name: 'user_agent', length: 300, nullable: true })
  userAgent?: string;

  /** Path on our site the click originated from when derivable from referer. */
  @Column({ name: 'landing_path', length: 200, nullable: true })
  landingPath?: string;

  @CreateDateColumn({ name: 'created_at' })
  @Index()
  createdAt: Date;
}
