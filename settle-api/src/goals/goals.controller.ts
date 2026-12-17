import { BadRequestException, Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { GoalsService } from './goals.service';
import { getClientIp } from '../utils/client-ip';

@Controller('goals')
@UseGuards(JwtAuthGuard)
export class GoalsController {
  constructor(
    private readonly goals: GoalsService,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
  ) {}

  @Get()
  get(@Req() req) {
    return this.goals.get(req.user.sub ?? req.user.id);
  }

  @Put()
  async upsert(@Req() req, @Body() body: { goal?: string; timeline?: string; state?: string; partnerContactConsent?: boolean }) {
    if (!body?.goal) throw new BadRequestException('goal is required');
    const userId = req.user.sub ?? req.user.id;
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    try {
      return await this.goals.upsert(userId, { goal: body.goal!, timeline: body.timeline, state: body.state, partnerContactConsent: body.partnerContactConsent }, {
        email: user?.email,
        phone: user?.phone,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
      });
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'invalid goal input');
    }
  }
}
