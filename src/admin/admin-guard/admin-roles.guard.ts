// ============================================
// src/admin/guards/admin-roles.guard.ts
// ============================================
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminRole } from '../entity/admin';

export const ADMIN_ROLES_KEY = 'adminRoles';

/**
 * Use this decorator on any route to restrict it to specific admin roles.
 *
 * @example
 * @RequireAdminRole(AdminRole.SUPER_ADMIN)
 * @Post('wallets/fund')
 */
export const RequireAdminRole = (...roles: AdminRole[]) =>
  SetMetadata(ADMIN_ROLES_KEY, roles);

@Injectable()
export class AdminRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<AdminRole[]>(
      ADMIN_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // No @RequireAdminRole decorator → any authenticated admin can access
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const { user } = context.switchToHttp().getRequest();

    if (!requiredRoles.includes(user?.role)) {
      throw new ForbiddenException(
        `Access denied. Required role(s): ${requiredRoles.join(', ')}`,
      );
    }

    return true;
  }
}