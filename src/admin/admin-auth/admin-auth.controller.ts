// ============================================
// src/admin/auth/admin-auth.controller.ts
// ============================================
import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminAuthService } from './admin-auth.service';
import { AdminJwtAuthGuard } from '../admin-guard/admin-jwt-auth.guard';
import { AdminRolesGuard, RequireAdminRole } from '../admin-guard/admin-roles.guard';
import { AdminRole, AdminStatus } from '../entity/admin';
import {
  AdminLoginDto,
  CreateAdminDto,
  ChangeAdminPasswordDto,
  ForgotAdminPasswordDto,
  ResetAdminPasswordDto,
  RefreshTokenDto,
} from '../dto/admin-auth.dto';

@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

 
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: AdminLoginDto, @Req() req: any) {
    const ip =
      req.headers['x-forwarded-for'] || req.ip || 'unknown';
    return this.adminAuthService.login(dto, ip);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshTokenDto) {
    return this.adminAuthService.refreshTokens(dto);
  }

  
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: ForgotAdminPasswordDto) {
    return this.adminAuthService.forgotPassword(dto);
  }

 
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetAdminPasswordDto) {
    return this.adminAuthService.resetPassword(dto);
  }

 
  @UseGuards(AdminJwtAuthGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Req() req: any) {
    return this.adminAuthService.logout(req.user._id.toString());
  }

 
  @UseGuards(AdminJwtAuthGuard)
  @Get('me')
  getProfile(@Req() req: any) {
    return this.adminAuthService.getProfile(req.user._id.toString());
  }

  
  @UseGuards(AdminJwtAuthGuard)
  @Patch('change-password')
  changePassword(@Body() dto: ChangeAdminPasswordDto, @Req() req: any) {
    return this.adminAuthService.changePassword(
      req.user._id.toString(),
      dto,
    );
  }


  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  @RequireAdminRole(AdminRole.SUPER_ADMIN)
  @Post('admins')
  createAdmin(@Body() dto: CreateAdminDto, @Req() req: any) {
    return this.adminAuthService.createAdmin(
      dto,
      req.user._id.toString(),
    );
  }

 
  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  @RequireAdminRole(AdminRole.SUPER_ADMIN)
  @Get('admins')
  getAllAdmins() {
    return this.adminAuthService.getAllAdmins();
  }

  @UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
  @RequireAdminRole(AdminRole.SUPER_ADMIN)
  @Patch('admins/:adminId/status')
  updateAdminStatus(
    @Param('adminId') adminId: string,
    @Body('status') status: AdminStatus,
    @Req() req: any,
  ) {
    return this.adminAuthService.updateAdminStatus(
      adminId,
      status,
      req.user._id.toString(),
    );
  }
}