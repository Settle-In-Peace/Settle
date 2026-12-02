import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities/user.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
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
    return {
      sub: payload.sub,
      id: payload.sub,
      email: payload.email,
      amr: payload.amr || [],
      role: payload.role,
      firstName: payload.firstName,
      lastName: payload.lastName,
      phone: payload.phone,
    };
  }
}