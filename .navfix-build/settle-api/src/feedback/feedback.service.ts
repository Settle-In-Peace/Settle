import {
  Injectable,
  BadRequestException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  FeatureRequest,
  FeatureRequestStatus,
} from './feature-request.entity';
import { FeatureRequestVote } from './feature-request-vote.entity';
import {
  CreateFeatureRequestDto,
  HomepageFeedbackDto,
} from './dto/create-feature-request.dto';
import { UpdateFeatureRequestDto } from './dto/update-feature-request.dto';
import { EmailService } from '../email/email.service';

/** Public shape — never leaks author email / user id. */
export interface PublicFeatureRequest {
  id: string;
  title: string;
  body?: string;
  category: string;
  status: FeatureRequestStatus;
  votes: number;
  authorName: string;
  createdAt: Date;
}

export interface AuthUserLike {
  sub?: string;
  id?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  role?: string;
}

@Injectable()
export class FeedbackService {
  private readonly logger = new Logger(FeedbackService.name);

  constructor(
    @InjectRepository(FeatureRequest)
    private readonly requests: Repository<FeatureRequest>,
    @InjectRepository(FeatureRequestVote)
    private readonly votesRepo: Repository<FeatureRequestVote>,
    private readonly emailService: EmailService,
  ) {}

  private toPublic(r: FeatureRequest): PublicFeatureRequest {
    return {
      id: r.id,
      title: r.title,
      body: r.body,
      category: r.category,
      status: r.status,
      votes: r.votes,
      authorName: r.authorName || 'Anonymous',
      createdAt: r.createdAt,
    };
  }

  async list(status?: string): Promise<PublicFeatureRequest[]> {
    const where = status ? { status: status as FeatureRequestStatus } : {};
    const rows = await this.requests.find({
      where,
      order: { votes: 'DESC', createdAt: 'DESC' },
      take: 200,
    });
    return rows.map((r) => this.toPublic(r));
  }

  async create(
    dto: CreateFeatureRequestDto,
    user?: AuthUserLike | null,
  ): Promise<PublicFeatureRequest> {
    const userId = user?.sub ?? user?.id;
    if (!userId && !dto.email) {
      throw new BadRequestException(
        'An email address is required for anonymous submissions.',
      );
    }

    const displayName = user
      ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email
      : dto.authorName;

    const entity = this.requests.create({
      title: dto.title.trim(),
      body: dto.body?.trim() || undefined,
      category: (dto.category || 'general').trim().toLowerCase(),
      status: FeatureRequestStatus.UNDER_REVIEW,
      votes: 0,
      authorName: displayName || undefined,
      authorEmail: (user?.email ?? dto.email?.trim().toLowerCase()) || undefined,
      authorUserId: userId ?? undefined,
    });

    const saved = await this.requests.save(entity);
    void this.notifyOwner(saved).catch((err) => {
      this.logger.warn(
        `Feedback owner notification failed for ${saved.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    });
    return this.toPublic(saved);
  }

  /** Private homepage feedback: email-only, never shown on the public roadmap. */
  async sendHomepageMessage(
    dto: HomepageFeedbackDto,
    user?: AuthUserLike | null,
  ): Promise<{ ok: true }> {
    const to = process.env.FEEDBACK_NOTIFY_EMAIL || 'settleinpeacenow@gmail.com';
    const message = dto.message.trim();
    if (message.length < 10) {
      throw new BadRequestException('Message must be at least 10 characters.');
    }
    const subject = `[Settle Feedback] ${message.replace(/\s+/g, ' ').slice(0, 40)}`;
    const contactEmail = dto.email?.trim().toLowerCase() || user?.email || 'Not provided';
    const contactName = dto.name?.trim() || (user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : '') || 'Anonymous';
    const html = `<div style="font-family:Arial,sans-serif;max-width:640px;line-height:1.5;color:#0f172a;">
      <h2 style="margin:0 0 16px;color:#0f172a;">New homepage feedback</h2>
      <table style="border-collapse:collapse;margin-bottom:16px;">
        <tr><td style="padding:6px 12px 6px 0;font-weight:700;color:#475569;">Name</td><td style="padding:6px 0;">${this.escapeHtml(contactName)}</td></tr>
        <tr><td style="padding:6px 12px 6px 0;font-weight:700;color:#475569;">Email</td><td style="padding:6px 0;">${this.escapeHtml(contactEmail)}</td></tr>
        <tr><td style="padding:6px 12px 6px 0;font-weight:700;color:#475569;">Submitted</td><td style="padding:6px 0;">${new Date().toISOString()}</td></tr>
      </table>
      <div style="padding:16px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;white-space:pre-wrap;">${this.escapeHtml(message)}</div>
      <p style="margin-top:16px;font-size:12px;color:#64748b;">Private homepage feedback — not posted to the public roadmap.</p>
    </div>`;

    const sent = await this.emailService.sendEmail(to, subject, html);
    if (!sent) {
      throw new ServiceUnavailableException(
        'Feedback could not be delivered right now. Please try again shortly.',
      );
    }
    return { ok: true };
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Notify the project inbox for every submission; storage remains the backup. */
  private async notifyOwner(request: FeatureRequest): Promise<void> {
    const to = process.env.FEEDBACK_NOTIFY_EMAIL || 'settleinpeacenow@gmail.com';
    const message = (request.body || request.title).replace(/\s+/g, ' ').trim();
    const subject = `[Settle Feedback] ${message.slice(0, 40)}`;
    const rows = [
      ['Name', request.authorName || 'Anonymous'],
      ['Email', request.authorEmail || 'Not provided'],
      ['Category', request.category || 'general'],
      ['Submitted', request.createdAt ? request.createdAt.toISOString() : new Date().toISOString()],
    ]
      .map(
        ([label, value]) =>
          `<tr><td style="padding:6px 12px 6px 0;font-weight:700;color:#475569;vertical-align:top;">${label}</td><td style="padding:6px 0;color:#0f172a;">${this.escapeHtml(value)}</td></tr>`,
      )
      .join('');
    const html = `<div style="font-family:Arial,sans-serif;max-width:640px;line-height:1.5;color:#0f172a;">
      <h2 style="margin:0 0 16px;color:#0f172a;">New homepage feedback</h2>
      <table style="border-collapse:collapse;margin-bottom:16px;">${rows}</table>
      <div style="padding:16px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;white-space:pre-wrap;">${this.escapeHtml(request.body || request.title)}</div>
      <p style="margin-top:16px;font-size:12px;color:#64748b;">Feedback ID: ${request.id}. This message is also stored in the feedback database.</p>
    </div>`;

    const sent = await this.emailService.sendEmail(to, subject, html);
    if (!sent) {
      this.logger.warn(`Feedback ${request.id} stored but owner email could not be sent`);
    }
  }

  /**
   * Toggle a vote for `voterId` on `requestId`, then recount authoritatively
   * from feature_request_votes so the denormalized counter can never drift.
   */
  async toggleVote(
    requestId: string,
    voterId: string,
  ): Promise<{ id: string; votes: number; voted: boolean }> {
    if (!voterId) {
      throw new BadRequestException('voterId is required.');
    }

    const request = await this.requests.findOne({ where: { id: requestId } });
    if (!request) throw new NotFoundException('Feature request not found');

    const existing = await this.votesRepo.findOne({
      where: { requestId, voterId },
    });

    let voted: boolean;
    if (existing) {
      await this.votesRepo.delete({ id: existing.id });
      voted = false;
    } else {
      try {
        await this.votesRepo.insert({ requestId, voterId });
        voted = true;
      } catch {
        // Unique-violation race: another request inserted the same pair —
        // treat as already voted and recount below.
        voted = true;
      }
    }

    const count = await this.votesRepo.count({ where: { requestId } });
    await this.requests.update({ id: requestId }, { votes: count });

    return { id: requestId, votes: count, voted };
  }

  /** Admin: update status / edit fields. */
  async update(
    id: string,
    dto: UpdateFeatureRequestDto,
  ): Promise<PublicFeatureRequest> {
    const request = await this.requests.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Feature request not found');

    if (dto.title !== undefined) request.title = dto.title.trim();
    if (dto.body !== undefined) request.body = dto.body.trim() || undefined;
    if (dto.category !== undefined)
      request.category = dto.category.trim().toLowerCase();
    if (dto.status !== undefined) request.status = dto.status;

    const saved = await this.requests.save(request);
    return this.toPublic(saved);
  }
}
