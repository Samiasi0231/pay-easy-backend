import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { Transaction, TransactionType, TransactionStatus } from './entities/trancsactions.entity';
import { TransactionQueryDto } from './dto/transaction-query.dot';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
  ) {}

  async create(transactionData: Partial<Transaction>): Promise<Transaction> {
    const transaction = this.transactionRepository.create({
      ...transactionData,
      reference: this.generateReference(),
    });

    return await this.transactionRepository.save(transaction);
  }

  async findById(id: string): Promise<Transaction> {
    const transaction = await this.transactionRepository.findOne({
      where: { _id: new ObjectId(id) } as any,
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    return transaction;
  }

  async findByReference(reference: string): Promise<Transaction> {
    return await this.transactionRepository.findOne({
      where: { reference } as any,
    });
  }

  async findUserTransactions(
    userId: string,
    query: TransactionQueryDto,
  ): Promise<{ transactions: Transaction[]; total: number; page: number; limit: number }> {
    const { type, status, startDate, endDate, page = 1, limit = 20 } = query;

    const where: any = { userId };

    if (type) where.type = type;
    if (status) where.status = status;

    const skip = (page - 1) * limit;

    const [transactions, total] = await this.transactionRepository.findAndCount({
      where,
      skip,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return {
      transactions,
      total,
      page: Number(page),
      limit: Number(limit),
    };
  }

  async updateStatus(id: string, status: TransactionStatus, errorMessage?: string): Promise<Transaction> {
    const transaction = await this.findById(id);

    transaction.status = status;
    if (errorMessage) {
      transaction.errorMessage = errorMessage;
    }

    return await this.transactionRepository.save(transaction);
  }

  async getStatistics(userId: string, period: string = '30days'): Promise<any> {
    // Calculate date range
    const endDate = new Date();
    const startDate = new Date();

    if (period === '7days') {
      startDate.setDate(startDate.getDate() - 7);
    } else if (period === '30days') {
      startDate.setDate(startDate.getDate() - 30);
    } else if (period === '90days') {
      startDate.setDate(startDate.getDate() - 90);
    }

    const transactions = await this.transactionRepository.find({
      where: {
        userId,
        createdAt: { $gte: startDate, $lte: endDate } as any,
      } as any,
    });

    const stats = {
      totalTransactions: transactions.length,
      successfulTransactions: transactions.filter(t => t.status === TransactionStatus.SUCCESS).length,
      totalSpent: transactions
        .filter(t => t.status === TransactionStatus.SUCCESS && t.type !== TransactionType.WALLET_TOPUP)
        .reduce((sum, t) => sum + Number(t.amount), 0),
      byType: {} as any,
    };

    // Group by type
    Object.values(TransactionType).forEach(type => {
      const typeTransactions = transactions.filter(t => t.type === type);
      stats.byType[type] = {
        count: typeTransactions.length,
        total: typeTransactions
          .filter(t => t.status === TransactionStatus.SUCCESS)
          .reduce((sum, t) => sum + Number(t.amount), 0),
      };
    });

    return stats;
  }

  private generateReference(): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 10000);
    return `TXN-${timestamp}-${random}`;
  }
}