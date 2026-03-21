import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminJwtAuthGuard } from '../admin/admin-guard/admin-jwt-auth.guard';
import { AdminRolesGuard, RequireAdminRole } from '../admin/admin-guard/admin-roles.guard';
import { AdminRole } from './entity/admin';
import {
  FundWalletDto,
  DebitWalletDto,
  TransactionQueryDto,
  UserQueryDto,
  UpdateTransactionStatusDto,
  UpdateUserStatusDto,
  DashboardStatsQueryDto,
} from './dto/admin.dto';

@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ── Dashboard ────────────────────────────────────────────────────

  @Get('dashboard')
  getDashboard(@Query() query: DashboardStatsQueryDto) {
    return this.adminService.getDashboardStats(query);
  }

  // ── Analytics ────────────────────────────────────────────────────

  @Get('analytics/volume')
  getVolumeChart(@Query('period') period: 'week' | 'month' | 'year' = 'month') {
    return this.adminService.getTransactionVolumeChart(period);
  }

  @Get('analytics/services')
  getServiceBreakdown(@Query('period') period: 'week' | 'month' | 'year' = 'month') {
    return this.adminService.getServiceBreakdown(period);
  }

  // ── Users ────────────────────────────────────────────────────────

  @Get('users')
  getAllUsers(@Query() query: UserQueryDto) {
    return this.adminService.getAllUsers(query);
  }

  @Get('users/:userId')
  getUserById(@Param('userId') userId: string) {
    return this.adminService.getUserById(userId);
  }

  @Patch('users/:userId/status')
  @RequireAdminRole(AdminRole.SUPER_ADMIN, AdminRole.ADMIN)
  updateUserStatus(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(userId, dto);
  }

  // ── Wallets ──────────────────────────────────────────────────────

  @Get('users/:userId/wallet')
  getWalletBalance(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.adminService.getWalletBalance(userId);
  }

  @Post('wallets/fund')
  @HttpCode(HttpStatus.OK)
  @RequireAdminRole(AdminRole.SUPER_ADMIN)
  fundWallet(@Body() dto: FundWalletDto, @Request() req: any) {
    return this.adminService.fundUserWallet(dto, req.user.id);
  }

  @Post('wallets/debit')
  @HttpCode(HttpStatus.OK)
  @RequireAdminRole(AdminRole.SUPER_ADMIN)
  debitWallet(@Body() dto: DebitWalletDto, @Request() req: any) {
    return this.adminService.debitUserWallet(dto, req.user.id);
  }

  // ── Transactions ─────────────────────────────────────────────────

  @Get('transactions')
  getAllTransactions(@Query() query: TransactionQueryDto) {
    return this.adminService.getAllTransactions(query);
  }

  @Get('transactions/:transactionId')
  getTransactionById(@Param('transactionId', ParseUUIDPipe) transactionId: string) {
    return this.adminService.getTransactionById(transactionId);
  }

  @Patch('transactions/:transactionId/status')
  @RequireAdminRole(AdminRole.SUPER_ADMIN)
  updateTransactionStatus(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() dto: UpdateTransactionStatusDto,
    @Request() req: any,
  ) {
    return this.adminService.updateTransactionStatus(transactionId, dto, req.user.id);
  }
}