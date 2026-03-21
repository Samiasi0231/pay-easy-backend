// ============================================
// src/admin/guards/admin-jwt-auth.guard.ts
// ============================================
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Applies the 'admin-jwt' passport strategy.
 * Must be used on every admin route instead of the regular JwtAuthGuard
 * so that regular user tokens can never access admin endpoints.
 */
@Injectable()
export class AdminJwtAuthGuard extends AuthGuard('admin-jwt') {}