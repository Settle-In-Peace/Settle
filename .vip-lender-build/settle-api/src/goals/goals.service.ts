import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserGoal } from './entities/user-goal.entity';
import { ConsentLog, ConsentType, ConsentMethod } from '../entities/consent-log.entity';

export const VALID_GOALS = ['home_purchase', 'home_refi', 'auto', 'business_funding', 'lower_rates', 'rent', 'rebuild', 'other'] as const;
export const VALID_TIMELINES = ['asap', '3-6', '6-12', 'improving'] as const;

/** Exact language snapshot the user assented to — stored verbatim in the
 *  consent log so the record proves what was on screen, not what we meant. */
export const PARTNER_CONSENT_LANGUAGE =
  'Optional — I agree Settle In Peace and its partners may contact me about offers related to my goals by phone, text, and email. Consent is not a condition of using the service.';

@Injectable()
export class GoalsService {
  constructor(
    @InjectRepository(UserGoal) private readonly goalsRepo: Repository<UserGoal>,
    @InjectRepository(ConsentLog) private readonly consentRepo: Repository<ConsentLog>,
  ) {}

  get(userId: string) {
    return this.goalsRepo.findOne({ where: { userId } });
  }

  async upsert(
    userId: string,
    input: { goal: string; timeline?: string; state?: string; partnerContactConsent?: boolean },
    context: { email?: string; phone?: string; ipAddress?: string; userAgent?: string },
  ) {
    if (!VALID_GOALS.includes(input.goal as (typeof VALID_GOALS)[number])) {
      throw new Error('invalid goal');
    }
    if (input.timeline && !VALID_TIMELINES.includes(input.timeline as (typeof VALID_TIMELINES)[number])) {
      throw new Error('invalid timeline');
    }
    let goal = await this.goalsRepo.findOne({ where: { userId } });
    if (!goal) {
      goal = this.goalsRepo.create({ userId, goal: input.goal, partnerContactConsent: false });
    }
    goal.goal = input.goal;
    goal.timeline = input.timeline || undefined;
    goal.state = input.state?.trim().slice(0, 2).toUpperCase() || undefined;
    // Consent can only move false→true or stay true here; revocation is a
    // separate explicit action so a casual re-save can't silently erase the record.
    const granting = input.partnerContactConsent === true && !goal.partnerContactConsent;
    if (granting) goal.partnerContactConsent = true;
    const saved = await this.goalsRepo.save(goal);

    if (granting) {
      await this.consentRepo.save(this.consentRepo.create({
        emailAddress: context.email,
        phoneNumber: context.phone,
        consentType: ConsentType.TCPA,
        consentMethod: ConsentMethod.WEB_FORM,
        granted: true,
        consentLanguage: PARTNER_CONSENT_LANGUAGE,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        consentTimestamp: new Date(),
      }));
    }
    return saved;
  }
}
