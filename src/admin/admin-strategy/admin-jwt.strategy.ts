
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { MongoRepository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { Admin, AdminStatus } from '../entity/admin';
import { jwtAdminConfig } from '../../config/admin-jwt.config';

export interface AdminJwtPayload {
  sub: string;      
  email: string;
  role: string;
  type: 'admin';    
  iat?: number;
  exp?: number;
}

@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, 'admin-jwt') {
  constructor(
    @InjectRepository(Admin)
    private readonly adminRepository: MongoRepository<Admin>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtAdminConfig.secret, // ✅ direct value — no ConfigService timing issue
    });
  }

  async validate(payload: AdminJwtPayload): Promise<Admin> {
    if (payload.type !== 'admin') {
      throw new UnauthorizedException('Invalid token type');
    }

    const admin = await this.adminRepository.findOne({
      where: { _id: new ObjectId(payload.sub) } as any,
    });

    if (!admin) {
      throw new UnauthorizedException('Admin account not found');
    }

    if (admin.status !== AdminStatus.ACTIVE) {
      throw new UnauthorizedException(
        `Admin account is ${admin.status}. Contact a super admin.`,
      );
    }

    return admin;
  }
}