import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum CardOfferType {
  PERSONAL = 'personal',
  BUSINESS = 'business',
  MONITORING = 'monitoring',
}

export enum BureauPull {
  EQUIFAX = 'equifax',
  EXPERIAN = 'experian',
  TRANSUNION = 'transunion',
  VARIES = 'varies',
  UNKNOWN = 'unknown',
}

@Entity('card_offers')
export class CardOffer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  issuer: string;

  @Column()
  productName: string;

  @Column({ type: 'varchar', default: CardOfferType.PERSONAL })
  type: CardOfferType;

  /** Affiliate network providing the tracked link (impact, cj, awin…). */
  @Column()
  network: string;

  /** Tracked click-out URL. Null until the program link is live. */
  @Column({ type: 'text', nullable: true })
  affiliateUrl: string | null;

  /** Issuer pre-qualification URL (soft pull) when one exists. */
  @Column({ type: 'text', nullable: true })
  prequalUrl: string | null;

  /** Human-readable payout basis, internal use — never shown as a user promise. */
  @Column({ type: 'varchar', nullable: true })
  payoutText: string | null;

  @Column({ type: 'varchar', default: BureauPull.UNKNOWN })
  bureauPull: BureauPull;

  @Column({ default: false })
  secured: boolean;

  /** Exact fee copy must come from issuer-published terms; null = not verified. */
  @Column({ type: 'varchar', nullable: true })
  annualFeeText: string | null;

  /** Rough credit band the product is marketed to: rebuilding|fair|good|any. */
  @Column({ type: 'varchar', default: 'any' })
  creditTier: string;

  /** Short factual descriptor — no outcome claims. */
  @Column({ type: 'varchar', nullable: true })
  descriptor: string | null;

  @Column({ default: true })
  active: boolean;

  @Column({ type: 'int', default: 100 })
  sortOrder: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
