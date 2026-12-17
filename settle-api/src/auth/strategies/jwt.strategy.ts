import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';
import { RefreshToken } from '../../entities/refresh-token.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
  ) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET must be set');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ['HS256'],
    });
  }

  async validate(payload: any) {
    // Account deletion is soft-delete for audit/FK retention, but access must
    // end immediately. Without this lookup a pre-deletion access token would
    // otherwise remain valid for the rest of its one-hour lifetime.
    const user = await this.users.findOne({
      where: { id: payload.sub },
      select: ['id', 'deletedAt'],
    });
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Account is no longer active');
    }

    if (typeof payload.sid === 'string' && payload.sid.length > 0) {
      const session = await this.refreshTokens.findOne({
        where: { id: payload.sid, userId: payload.sub },
        select: ['id', 'revokedAt'],
      });
      if (!session || session.revokedAt) {
        throw new UnauthorizedException('Session is no longer active');
      }
    }

    return {
      sub: payload.sub,
      id: payload.sub,
      email: payload.email,
      amr: payload.amr || [],
      sessionId: payload.sid,
      role: payload.role,
      firstName: payload.firstName,
      lastName: payload.lastName,
      phone: payload.phone,
    };
  }
}