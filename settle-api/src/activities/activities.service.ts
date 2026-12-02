import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Activity } from '../entities/activity.entity';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity)
    private activitiesRepository: Repository<Activity>,
  ) {}

  async createActivity(userId: string, type: string, description?: string, metadata?: Record<string, any>) {
    const activity = this.activitiesRepository.create({
      userId,
      type,
      description,
      metadata,
    });
    return this.activitiesRepository.save(activity);
  }

  async getUserActivities(userId: string, limit: number = 10) {
    return this.activitiesRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Redact direct identifiers from activity metadata during account erasure.
   * The audit events themselves remain (useful for security/abuse review), but
   * email/phone/name values — including nested profile-update payloads — are
   * removed. Self-deletion is rare, so the simple row-at-a-time pass is fine.
   */
  async redactUserPii(userId: string): Promise<void> {
    const piiKeys = new Set(['email', 'phone', 'firstName', 'lastName']);
    const redact = (value: any): any => {
      if (Array.isArray(value)) return value.map(redact);
      if (value && typeof value === 'object') {
        return Object.fromEntries(
          Object.entries(value).map(([key, nested]) => [
            key,
            piiKeys.has(key) ? null : redact(nested),
          ]),
        );
      }
      return value;
    };

    const rows = await this.activitiesRepository.find({
      where: { userId },
      select: ['id', 'metadata'],
    });
    for (const row of rows) {
      if (!row.metadata) continue;
      await this.activitiesRepository.update(row.id, {
        metadata: redact(row.metadata),
      });
    }
  }
}