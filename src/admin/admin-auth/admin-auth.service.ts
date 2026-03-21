// ============================================
// src/admin/auth/admin-auth.service.ts
// ============================================
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MongoRepository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import {
  Admin,
  AdminRole,
  AdminStatus,
} from '../entity/admin';
import {
  AdminLoginDto,
  CreateAdminDto,
  ChangeAdminPasswordDto,
  ForgotAdminPasswordDto,
  ResetAdminPasswordDto,
  RefreshTokenDto,
} from '../dto/admin-auth.dto';
import { AdminJwtPayload } from '../admin-strategy/admin-jwt.strategy';
import { jwtAdminConfig } from '../../config/admin-jwt.config';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 30;
const RESET_TOKEN_EXPIRES_MINUTES = 60;
const REFRESH_TOKEN_EXPIRES_DAYS = 7;

@Injectable()
export class AdminAuthService {
  private readonly logger = new Logger(AdminAuthService.name);

  constructor(
    @InjectRepository(Admin)
    private readonly adminRepository: MongoRepository<Admin>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {
    this.logger.log('✅ AdminAuthService initialized');
    this.ensureSuperAdminExists();
  }

  // ============== LOGIN ==============

  async login(dto: AdminLoginDto, ip: string): Promise<any> {
    // addSelect equivalent in TypeORM MongoDB — find then manually load password
    const admin = await this.adminRepository.findOne({
      where: { email: dto.email.toLowerCase() } as any,
    });

    // Re-fetch with password using MongoRepository's native cursor
    const adminWithPassword = await this.adminRepository
      .findOne({ where: { email: dto.email.toLowerCase() } as any })
      .then(() =>
        this.adminRepository.aggregate([
          { $match: { email: dto.email.toLowerCase() } },
          {
            $project: {
              firstName: 1, lastName: 1, email: 1, role: 1, status: 1,
              password: 1, failedLoginAttempts: 1, lockedUntil: 1, lastLoginAt: 1,
            },
          },
        ]).toArray(),
      )
      .then((results: any[]) => results[0] ?? null);

    if (!adminWithPassword) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (adminWithPassword.status === AdminStatus.SUSPENDED) {
      throw new ForbiddenException(
        'Your account has been suspended. Contact a super admin.',
      );
    }

    if (adminWithPassword.status === AdminStatus.INACTIVE) {
      throw new ForbiddenException(
        'Your account is inactive. Contact a super admin.',
      );
    }

    const isLocked =
      adminWithPassword.lockedUntil &&
      new Date(adminWithPassword.lockedUntil) > new Date();

    if (isLocked) {
      const minutesLeft = Math.ceil(
        (new Date(adminWithPassword.lockedUntil).getTime() - Date.now()) / 60000,
      );
      throw new UnauthorizedException(
        `Account locked. Try again in ${minutesLeft} minute(s).`,
      );
    }

    const passwordValid = await bcrypt.compare(
      dto.password,
      adminWithPassword.password,
    );

    if (!passwordValid) {
      await this.handleFailedLogin(adminWithPassword._id);
      throw new UnauthorizedException('Invalid email or password');
    }

    // Reset lockout state and record login
    await this.adminRepository.updateOne(
      { _id: adminWithPassword._id },
      {
        $set: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
          lastLoginIp: ip,
        },
      },
    );

    // Re-fetch clean admin (without password) for response
    const cleanAdmin = await this.adminRepository.findOne({
      where: { _id: adminWithPassword._id } as any,
    });

    const tokens = await this.generateTokens(cleanAdmin!);

    this.logger.log(
      `✅ Admin login: ${cleanAdmin!.email} (${cleanAdmin!.role}) from ${ip}`,
    );

    return {
      status: 'success',
      message: 'Login successful',
      admin: this.sanitize(cleanAdmin!),
      ...tokens,
    };
  }

  // ============== REFRESH TOKENS ==============

  async refreshTokens(dto: RefreshTokenDto): Promise<any> {
    // Fetch all admins that have a refresh token set
    const adminsWithTokens = await this.adminRepository
      .aggregate([
        { $match: { refreshToken: { $ne: null } } },
        {
          $project: {
            refreshToken: 1,
            refreshTokenExpiresAt: 1,
            status: 1,
            email: 1,
            role: 1,
          },
        },
      ])
      .toArray() as any[];

    let matched: any = null;

    for (const admin of adminsWithTokens) {
      if (!admin.refreshToken) continue;
      const match = await bcrypt.compare(dto.refreshToken, admin.refreshToken);
      if (match) {
        matched = admin;
        break;
      }
    }

    if (!matched) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (
      !matched.refreshTokenExpiresAt ||
      new Date(matched.refreshTokenExpiresAt) < new Date()
    ) {
      await this.adminRepository.updateOne(
        { _id: matched._id },
        { $set: { refreshToken: null, refreshTokenExpiresAt: null } },
      );
      throw new UnauthorizedException(
        'Refresh token expired. Please log in again.',
      );
    }

    if (matched.status !== AdminStatus.ACTIVE) {
      throw new UnauthorizedException('Account is no longer active');
    }

    const cleanAdmin = await this.adminRepository.findOne({
      where: { _id: matched._id } as any,
    });

    const tokens = await this.generateTokens(cleanAdmin!);
    this.logger.log(`🔄 Tokens refreshed for admin: ${matched.email}`);

    return {
      status: 'success',
      message: 'Tokens refreshed successfully',
      ...tokens,
    };
  }

  // ============== LOGOUT ==============

  async logout(adminId: string): Promise<any> {
    await this.adminRepository.updateOne(
      { _id: new ObjectId(adminId) },
      { $set: { refreshToken: null, refreshTokenExpiresAt: null } },
    );
    this.logger.log(`Admin logged out: ${adminId}`);
    return { status: 'success', message: 'Logged out successfully' };
  }

  // ============== PROFILE ==============

  async getProfile(adminId: string): Promise<any> {
    const admin = await this.adminRepository.findOne({
      where: { _id: new ObjectId(adminId) } as any,
    });
    if (!admin) throw new NotFoundException('Admin account not found');
    return { status: 'success', data: this.sanitize(admin) };
  }

  // ============== PASSWORD MANAGEMENT ==============

  async changePassword(
    adminId: string,
    dto: ChangeAdminPasswordDto,
  ): Promise<any> {
    const [adminWithPassword] = await this.adminRepository
      .aggregate([
        { $match: { _id: new ObjectId(adminId) } },
        { $project: { password: 1, email: 1 } },
      ])
      .toArray() as any[];

    if (!adminWithPassword) {
      throw new NotFoundException('Admin account not found');
    }

    const valid = await bcrypt.compare(
      dto.currentPassword,
      adminWithPassword.password,
    );
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from the current password',
      );
    }

    const hashed = await bcrypt.hash(dto.newPassword, 12);
    await this.adminRepository.updateOne(
      { _id: new ObjectId(adminId) },
      { $set: { password: hashed } },
    );

    this.logger.log(`Admin ${adminWithPassword.email} changed their password`);
    return { status: 'success', message: 'Password changed successfully' };
  }

  async forgotPassword(dto: ForgotAdminPasswordDto): Promise<any> {
    const admin = await this.adminRepository.findOne({
      where: { email: dto.email.toLowerCase() } as any,
    });

    // Always return same message to prevent email enumeration
    if (!admin) {
      return {
        status: 'success',
        message: 'If that email is registered, a reset link has been sent.',
      };
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');

    const expiresAt = new Date();
    expiresAt.setMinutes(
      expiresAt.getMinutes() + RESET_TOKEN_EXPIRES_MINUTES,
    );

    await this.adminRepository.updateOne(
      { _id: admin._id },
      {
        $set: {
          passwordResetToken: hashedToken,
          passwordResetExpiresAt: expiresAt,
        },
      },
    );

    this.logger.log(`Password reset token generated for: ${admin.email}`);
    // TODO: await this.mailService.sendAdminPasswordReset(admin.email, resetToken);

    return {
      status: 'success',
      message: 'If that email is registered, a reset link has been sent.',
      // ⚠️ Remove _devToken before going to production
      _devToken:
        this.config.get('NODE_ENV') !== 'production' ? resetToken : undefined,
    };
  }

  async resetPassword(dto: ResetAdminPasswordDto): Promise<any> {
    const hashedToken = crypto
      .createHash('sha256')
      .update(dto.token)
      .digest('hex');

    const [admin] = await this.adminRepository
      .aggregate([
        { $match: { passwordResetToken: hashedToken } },
        {
          $project: {
            email: 1,
            passwordResetToken: 1,
            passwordResetExpiresAt: 1,
          },
        },
      ])
      .toArray() as any[];

    if (!admin) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    if (
      !admin.passwordResetExpiresAt ||
      new Date(admin.passwordResetExpiresAt) < new Date()
    ) {
      throw new BadRequestException(
        'Reset token has expired. Please request a new one.',
      );
    }

    const hashed = await bcrypt.hash(dto.newPassword, 12);

    await this.adminRepository.updateOne(
      { _id: admin._id },
      {
        $set: {
          password: hashed,
          passwordResetToken: null,
          passwordResetExpiresAt: null,
          refreshToken: null,         // invalidate all active sessions
          refreshTokenExpiresAt: null,
        },
      },
    );

    this.logger.log(`Admin ${admin.email} reset their password`);
    return {
      status: 'success',
      message: 'Password reset successfully. Please log in.',
    };
  }

  // ============== ADMIN MANAGEMENT (SUPER_ADMIN ONLY) ==============

  async createAdmin(dto: CreateAdminDto, createdById: string): Promise<any> {
    const existing = await this.adminRepository.findOne({
      where: { email: dto.email.toLowerCase() } as any,
    });

    if (existing) {
      throw new ConflictException('An admin with this email already exists');
    }

    const admin = this.adminRepository.create({
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email.toLowerCase(),
      password: dto.password, // hashed by @BeforeInsert hook
      role: dto.role,
      status: AdminStatus.ACTIVE,
      createdBy: createdById,
    });

    await this.adminRepository.save(admin);

    this.logger.log(
      `Admin ${admin.email} (${admin.role}) created by ${createdById}`,
    );

    return {
      status: 'success',
      message: 'Admin account created successfully',
      data: this.sanitize(admin),
    };
  }

  async getAllAdmins(): Promise<any> {
    const admins = await this.adminRepository.find({
      order: { createdAt: 'DESC' } as any,
    });

    return {
      status: 'success',
      data: admins.map((a) => this.sanitize(a)),
    };
  }

  async updateAdminStatus(
    targetAdminId: string,
    status: AdminStatus,
    requesterId: string,
  ): Promise<any> {
    if (targetAdminId === requesterId) {
      throw new BadRequestException(
        'You cannot change your own account status',
      );
    }

    const admin = await this.adminRepository.findOne({
      where: { _id: new ObjectId(targetAdminId) } as any,
    });
    if (!admin) throw new NotFoundException('Admin account not found');

    // Protect the last active super admin
    if (
      admin.role === AdminRole.SUPER_ADMIN &&
      status !== AdminStatus.ACTIVE
    ) {
      const activeSuperAdmins = await this.adminRepository.count({
        where: {
          role: AdminRole.SUPER_ADMIN,
          status: AdminStatus.ACTIVE,
        } as any,
      });

      if (activeSuperAdmins <= 1) {
        throw new ForbiddenException(
          'Cannot deactivate the last active super admin',
        );
      }
    }

    await this.adminRepository.updateOne(
      { _id: new ObjectId(targetAdminId) },
      { $set: { status } },
    );

    this.logger.log(
      `Admin ${targetAdminId} status → ${status} by ${requesterId}`,
    );

    return {
      status: 'success',
      message: `Admin account ${status} successfully`,
    };
  }

  // ============== PRIVATE HELPERS ==============

  private async generateTokens(admin: Admin): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
  }> {
    const payload: AdminJwtPayload = {
      sub: admin._id.toString(),
      email: admin.email,
      role: admin.role,
      type: 'admin',
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: jwtAdminConfig.secret,
      expiresIn: jwtAdminConfig.signOptions?.expiresIn as string ?? '1d',
    });

    const refreshToken = crypto.randomBytes(40).toString('hex');
    const hashedRefresh = await bcrypt.hash(refreshToken, 10);

    const refreshExpiry = new Date();
    refreshExpiry.setDate(
      refreshExpiry.getDate() + REFRESH_TOKEN_EXPIRES_DAYS,
    );

    await this.adminRepository.updateOne(
      { _id: admin._id },
      {
        $set: {
          refreshToken: hashedRefresh,
          refreshTokenExpiresAt: refreshExpiry,
        },
      },
    );

    return {
      accessToken,
      refreshToken, // plain — sent once, never stored in plain form
      expiresIn: 15 * 60,
    };
  }

  private async handleFailedLogin(adminId: ObjectId): Promise<void> {
    const [admin] = await this.adminRepository
      .aggregate([
        { $match: { _id: adminId } },
        { $project: { failedLoginAttempts: 1, email: 1 } },
      ])
      .toArray() as any[];

    const attempts = (admin?.failedLoginAttempts ?? 0) + 1;
    const update: any = { failedLoginAttempts: attempts };

    if (attempts >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = new Date();
      lockedUntil.setMinutes(
        lockedUntil.getMinutes() + LOCK_DURATION_MINUTES,
      );
      update.lockedUntil = lockedUntil;
      this.logger.warn(
        `Admin locked: ${admin?.email} after ${attempts} failed attempts`,
      );
    }

    await this.adminRepository.updateOne(
      { _id: adminId },
      { $set: update },
    );
  }

  private sanitize(admin: Admin): Partial<Admin> {
    const {
      password,
      refreshToken,
      refreshTokenExpiresAt,
      passwordResetToken,
      passwordResetExpiresAt,
      ...safe
    } = admin;
    return safe;
  }

  private async ensureSuperAdminExists(): Promise<void> {
    const count = await this.adminRepository.count();
    if (count > 0) return;

    const email =
      this.config.get<string>('SUPER_ADMIN_EMAIL') ?? 'superadmin@example.com';
    const password =
      this.config.get<string>('SUPER_ADMIN_PASSWORD') ?? 'Admin@1234!';

    const admin = this.adminRepository.create({
      firstName: 'Super',
      lastName: 'Admin',
      email,
      password, // hashed by @BeforeInsert
      role: AdminRole.SUPER_ADMIN,
      status: AdminStatus.ACTIVE,
    });

    await this.adminRepository.save(admin);

    this.logger.warn(
      `🔐 Default super admin seeded: ${email} — CHANGE THE PASSWORD IMMEDIATELY`,
    );
  }
}