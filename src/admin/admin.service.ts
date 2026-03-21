// ============================================
// src/admin/admin.service.ts
// ============================================
import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MongoRepository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { WalletService } from '../wallet/wallet.service';
import { TransactionsService } from '../transactions/transactions.service';
import {
  TransactionStatus,
  TransactionType,
} from '../transactions/entities/trancsactions.entity';
import {
  FundWalletDto,
  DebitWalletDto,
  TransactionQueryDto,
  UserQueryDto,
  UpdateTransactionStatusDto,
  UpdateUserStatusDto,
  DashboardStatsQueryDto,
} from './dto/admin.dto';

// ⚠️ Update these imports to match your actual entity class names and paths
import { User } from '../users/entities/user.entity';
import { Transaction } from '../transactions/entities/trancsactions.entity';
import { Wallet } from '../wallet/entities/wallet.entity';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly walletService: WalletService,
    private readonly transactionsService: TransactionsService,
    @InjectRepository(User)
    private readonly userRepository: MongoRepository<User>,
    @InjectRepository(Transaction)
    private readonly transactionRepository: MongoRepository<Transaction>,
    @InjectRepository(Wallet)
    private readonly walletRepository: MongoRepository<Wallet>,
  ) {
    this.logger.log('✅ AdminService initialized');
  }

  // ============== DASHBOARD ==============

  async getDashboardStats(query: DashboardStatsQueryDto): Promise<any> {
    const { from, to } = this.getDateRange(query.period ?? 'today');

    const [
      totalUsers,
      activeUsers,
      totalTransactions,
      successfulTransactions,
      failedTransactions,
      pendingTransactions,
      revenueResult,
      revenueByType,
      recentTransactions,
      topUsers,
    ] = await Promise.all([
      this.userRepository.count(),
      this.userRepository.count({ where: { isActive: true } as any }),

      this.transactionRepository.count({
        where: { createdAt: { $gte: from, $lte: to } } as any,
      }),
      this.transactionRepository.count({
        where: {
          status: TransactionStatus.SUCCESS,
          createdAt: { $gte: from, $lte: to },
        } as any,
      }),
      this.transactionRepository.count({
        where: {
          status: TransactionStatus.FAILED,
          createdAt: { $gte: from, $lte: to },
        } as any,
      }),
      this.transactionRepository.count({
        where: {
          status: TransactionStatus.PENDING,
          createdAt: { $gte: from, $lte: to },
        } as any,
      }),

      // Total revenue
      this.transactionRepository
        .aggregate([
          {
            $match: {
              status: TransactionStatus.SUCCESS,
              createdAt: { $gte: from, $lte: to },
            },
          },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ])
        .toArray(),

      // Revenue by type
      this.transactionRepository
        .aggregate([
          {
            $match: {
              status: TransactionStatus.SUCCESS,
              createdAt: { $gte: from, $lte: to },
            },
          },
          {
            $group: {
              _id: '$type',
              total: { $sum: '$amount' },
              count: { $sum: 1 },
            },
          },
          { $project: { _id: 0, type: '$_id', total: 1, count: 1 } },
        ])
        .toArray(),

      // 10 most recent transactions
      this.transactionRepository
        .aggregate([
          { $match: { createdAt: { $gte: from, $lte: to } } },
          { $sort: { createdAt: -1 } },
          { $limit: 10 },
          {
            $lookup: {
              from: 'users',
              localField: 'userId',
              foreignField: '_id',
              as: 'user',
            },
          },
          { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              amount: 1, type: 1, status: 1, reference: 1, description: 1, createdAt: 1,
              'user.firstName': 1, 'user.lastName': 1, 'user.email': 1,
            },
          },
        ])
        .toArray(),

      // Top 5 users by volume
      this.transactionRepository
        .aggregate([
          {
            $match: {
              status: TransactionStatus.SUCCESS,
              createdAt: { $gte: from, $lte: to },
            },
          },
          {
            $group: {
              _id: '$userId',
              totalVolume: { $sum: '$amount' },
              transactionCount: { $sum: 1 },
            },
          },
          { $sort: { totalVolume: -1 } },
          { $limit: 5 },
          {
            $lookup: {
              from: 'users',
              localField: '_id',
              foreignField: '_id',
              as: 'user',
            },
          },
          { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              userId: '$_id',
              totalVolume: 1,
              transactionCount: 1,
              'user.firstName': 1,
              'user.lastName': 1,
              'user.email': 1,
            },
          },
        ])
        .toArray(),
    ]);

    const totalRevenue = (revenueResult as any[])[0]?.total ?? 0;
    const successRate =
      totalTransactions > 0
        ? ((successfulTransactions / totalTransactions) * 100).toFixed(1)
        : '0.0';

    return {
      period: query.period,
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: totalUsers - activeUsers,
      },
      transactions: {
        total: totalTransactions,
        successful: successfulTransactions,
        failed: failedTransactions,
        pending: pendingTransactions,
        successRate: `${successRate}%`,
      },
      revenue: { total: totalRevenue, byType: revenueByType },
      recentTransactions,
      topUsers,
    };
  }

  // ============== ANALYTICS ==============

  async getTransactionVolumeChart(
    period: 'week' | 'month' | 'year',
  ): Promise<any> {
    const { from, to } = this.getDateRange(period);

    const dateGroup =
      period === 'year'
        ? { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }
        : {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' },
          };

    const chart = await this.transactionRepository
      .aggregate([
        {
          $match: {
            status: TransactionStatus.SUCCESS,
            createdAt: { $gte: from, $lte: to },
          },
        },
        {
          $group: {
            _id: { ...dateGroup, type: '$type' },
            volume: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
      ])
      .toArray();

    return { period, chart };
  }

  async getServiceBreakdown(period: 'week' | 'month' | 'year'): Promise<any> {
    const { from, to } = this.getDateRange(period);

    const breakdown = await this.transactionRepository
      .aggregate([
        { $match: { createdAt: { $gte: from, $lte: to } } },
        {
          $group: {
            _id: '$type',
            count: { $sum: 1 },
            totalVolume: { $sum: '$amount' },
            successful: {
              $sum: {
                $cond: [{ $eq: ['$status', TransactionStatus.SUCCESS] }, 1, 0],
              },
            },
            failed: {
              $sum: {
                $cond: [{ $eq: ['$status', TransactionStatus.FAILED] }, 1, 0],
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            service: '$_id',
            count: 1,
            totalVolume: 1,
            successful: 1,
            failed: 1,
          },
        },
        { $sort: { totalVolume: -1 } },
      ])
      .toArray();

    return { period, breakdown };
  }

  // ============== USER MANAGEMENT ==============

  async getAllUsers(query: UserQueryDto): Promise<any> {
    const { page = 1, limit = 20, search, isActive, isVerified } = query;
    const skip = (page - 1) * limit;
    const filter: any = {};

    if (isActive !== undefined) filter.isActive = isActive;
    if (isVerified !== undefined) filter.isVerified = isVerified;
    if (search) {
      filter.$or = [
        { email: { $regex: search, $options: 'i' } },
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.userRepository.find({
        where: filter,
        order: { createdAt: 'DESC' } as any,
        skip,
        take: limit,
      }),
      this.userRepository.count({ where: filter }),
    ]);

    // Strip sensitive fields
    const safeUsers = users.map(({ password, pin, ...u }: any) => u);

    return {
      data: safeUsers,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getUserById(userId: string): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { _id: new ObjectId(userId) } as any,
    });

    if (!user) throw new NotFoundException(`User ${userId} not found`);

    const { password, pin, ...safeUser } = user as any;

    const [stats, recentTransactions] = await Promise.all([
      this.transactionRepository
        .aggregate([
          { $match: { userId: new ObjectId(userId) } },
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              total: { $sum: '$amount' },
            },
          },
          { $project: { _id: 0, status: '$_id', count: 1, total: 1 } },
        ])
        .toArray(),
      this.transactionRepository.find({
        where: { userId: new ObjectId(userId) } as any,
        order: { createdAt: 'DESC' } as any,
        take: 10,
      }),
    ]);

    return { ...safeUser, stats, recentTransactions };
  }

  async updateUserStatus(
    userId: string,
    dto: UpdateUserStatusDto,
  ): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { _id: new ObjectId(userId) } as any,
    });
    if (!user) throw new NotFoundException(`User ${userId} not found`);

    await this.userRepository.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { isActive: dto.isActive } },
    );

    this.logger.log(
      `User ${userId} ${dto.isActive ? 'activated' : 'deactivated'}. Reason: ${dto.reason ?? 'N/A'}`,
    );

    return {
      status: 'success',
      message: `User ${dto.isActive ? 'activated' : 'deactivated'} successfully`,
      userId,
    };
  }

  // ============== WALLET MANAGEMENT ==============

  async getWalletBalance(userId: string): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { _id: new ObjectId(userId) } as any,
    });
    if (!user) throw new NotFoundException(`User ${userId} not found`);

    const wallet = await this.walletRepository.findOne({
      where: { userId: new ObjectId(userId) } as any,
    });

    return {
      userId,
      balance: wallet?.balance ?? 0,
      ledgerBalance: wallet?.ledgerBalance ?? 0,
      currency: 'NGN',
    };
  }

  async fundUserWallet(dto: FundWalletDto, adminId: string): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { _id: new ObjectId(dto.userId) } as any,
    });
    if (!user) throw new NotFoundException(`User ${dto.userId} not found`);

    await this.walletService.credit(dto.userId, dto.amount);

    await this.transactionsService.create({
      userId: dto.userId,
      type: TransactionType.WALLET_TOPUP,
      status: TransactionStatus.SUCCESS,
      amount: dto.amount,
      fee: 0,
      totalAmount: dto.amount,
      description: `Admin wallet funding — ${dto.reason}`,
      metadata: {
        adminId,
        reason: dto.reason,
        source: 'admin_credit',
      } as any,
    });

    this.logger.log(
      `Admin ${adminId} credited NGN${dto.amount} to user ${dto.userId}`,
    );

    return {
      status: 'success',
      message: `NGN${dto.amount.toLocaleString()} credited to wallet successfully`,
      userId: dto.userId,
      amount: dto.amount,
    };
  }

  async debitUserWallet(dto: DebitWalletDto, adminId: string): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { _id: new ObjectId(dto.userId) } as any,
    });
    if (!user) throw new NotFoundException(`User ${dto.userId} not found`);

    await this.walletService.debit(dto.userId, dto.amount);

    await this.transactionsService.create({
      userId: dto.userId,
      type: TransactionType.WALLET_WITHDRAWAL,
      status: TransactionStatus.SUCCESS,
      amount: dto.amount,
      fee: 0,
      totalAmount: dto.amount,
      description: `Admin wallet debit — ${dto.reason}`,
      metadata: {
        adminId,
        reason: dto.reason,
        source: 'admin_debit',
      } as any,
    });

    this.logger.log(
      `Admin ${adminId} debited NGN${dto.amount} from user ${dto.userId}`,
    );

    return {
      status: 'success',
      message: `NGN${dto.amount.toLocaleString()} debited from wallet successfully`,
      userId: dto.userId,
      amount: dto.amount,
    };
  }

  // ============== TRANSACTION MANAGEMENT ==============

  async getAllTransactions(query: TransactionQueryDto): Promise<any> {
    const {
      page = 1, limit = 20, status, type, from, to, userId, search,
    } = query;
    const skip = (page - 1) * limit;
    const filter: any = {};

    if (status) filter.status = status;
    if (type) filter.type = type;
    if (userId) filter.userId = new ObjectId(userId);
    if (from && to) {
      filter.createdAt = { $gte: new Date(from), $lte: new Date(to) };
    }
    if (search) {
      filter.$or = [
        { reference: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const [transactions, total] = await Promise.all([
      this.transactionRepository.find({
        where: filter,
        order: { createdAt: 'DESC' } as any,
        skip,
        take: limit,
      }),
      this.transactionRepository.count({ where: filter }),
    ]);

    return {
      data: transactions,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async getTransactionById(transactionId: string): Promise<any> {
    const transaction = await this.transactionRepository.findOne({
      where: { _id: new ObjectId(transactionId) } as any,
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction ${transactionId} not found`);
    }

    return transaction;
  }

  async updateTransactionStatus(
    transactionId: string,
    dto: UpdateTransactionStatusDto,
    adminId: string,
  ): Promise<any> {
    const transaction = await this.transactionRepository.findOne({
      where: { _id: new ObjectId(transactionId) } as any,
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction ${transactionId} not found`);
    }

    const allowedTransitions: Record<string, string[]> = {
      [TransactionStatus.PENDING]: [TransactionStatus.PROCESSING, TransactionStatus.FAILED],
      [TransactionStatus.PROCESSING]: [TransactionStatus.SUCCESS, TransactionStatus.FAILED],
      [TransactionStatus.SUCCESS]: [],
      [TransactionStatus.FAILED]: [TransactionStatus.PENDING],
    };

    if (!allowedTransitions[transaction.status]?.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot transition from ${transaction.status} to ${dto.status}`,
      );
    }

    await this.transactionRepository.updateOne(
      { _id: new ObjectId(transactionId) },
      {
        $set: {
          status: dto.status,
          'metadata.adminOverride': {
            adminId,
            note: dto.note ?? null,
            at: new Date().toISOString(),
          },
        },
      },
    );

    this.logger.log(
      `Admin ${adminId} updated transaction ${transactionId}: ${transaction.status} → ${dto.status}`,
    );

    return {
      status: 'success',
      message: `Transaction status updated to ${dto.status}`,
      transactionId,
    };
  }

  // ============== HELPERS ==============

  private getDateRange(period: string): { from: Date; to: Date } {
    const to = new Date();
    const from = new Date();

    switch (period) {
      case 'today': from.setHours(0, 0, 0, 0); break;
      case 'week': from.setDate(from.getDate() - 7); break;
      case 'month': from.setMonth(from.getMonth() - 1); break;
      case 'year': from.setFullYear(from.getFullYear() - 1); break;
      default: from.setHours(0, 0, 0, 0);
    }

    return { from, to };
  }
}