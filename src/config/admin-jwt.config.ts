import { JwtModuleOptions } from '@nestjs/jwt';

export const jwtAdminConfig: JwtModuleOptions = {
  secret: process.env.ADMIN_JWT_SECRET || 'superadmin_secret',
  signOptions: {
    expiresIn: process.env.ADMIN_JWT_EXPIRES_IN || '1d',
  },
};