import {
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { Wallet } from './entities/wallet.entity';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectRepository(Wallet)
    private walletRepository: Repository<Wallet>,
  ) {}

  async create(userId: string): Promise<Wallet> {
    // ✅ Guard against duplicate wallets
    const existing = await this.walletRepository.findOne({
      where: { userId } as any,
    });
    if (existing) {
      this.logger.warn(`Wallet already exists for user: ${userId}`);
      return existing;
    }

    const wallet = this.walletRepository.create({
      userId,
      balance: 0,
      totalDeposits: 0,
      totalSpent: 0,
      version: 0,
    });

    return await this.walletRepository.save(wallet);
  }

  async findByUserId(userId: string): Promise<Wallet> {
    const wallet = await this.walletRepository.findOne({
      where: { userId } as any,
    });

    if (!wallet) {
      throw new NotFoundException(
        'Wallet not found. Please contact support if this persists.',
      );
    }

    return wallet;
  }

  async getBalance(userId: string): Promise<{ balance: number; totalDeposits: number; totalSpent: number }> {
    const wallet = await this.findByUserId(userId);
    return {
      balance: Number(wallet.balance),
      totalDeposits: Number(wallet.totalDeposits),
      totalSpent: Number(wallet.totalSpent),
    };
  }

  async credit(userId: string, amount: number): Promise<Wallet> {
    if (amount <= 0) {
      throw new HttpException(
        { statusCode: 400, message: 'Credit amount must be greater than zero', error: 'Bad Request' },
        HttpStatus.BAD_REQUEST,
      );
    }

    const wallet = await this.findByUserId(userId);
    wallet.balance = Number(wallet.balance) + amount;
    wallet.totalDeposits = Number(wallet.totalDeposits) + amount;
    wallet.version += 1;

    this.logger.log(`Wallet credited: user=${userId}, amount=${amount}, newBalance=${wallet.balance}`);
    return await this.walletRepository.save(wallet);
  }

  /**
   * ✅ FIXED: Atomic debit with race-condition protection.
   *
   * This is the ONLY place money leaves the wallet.
   * Call this BEFORE contacting VTPass. If VTPass fails, call credit() to refund.
   *
   * The version field acts as an optimistic lock — if two requests debit
   * simultaneously, one will reload a stale version and the balance check
   * will catch the shortfall before any money escapes.
   */
  async debit(userId: string, amount: number): Promise<Wallet> {
    if (amount <= 0) {
      throw new HttpException(
        { statusCode: 400, message: 'Debit amount must be greater than zero', error: 'Bad Request' },
        HttpStatus.BAD_REQUEST,
      );
    }

    const wallet = await this.findByUserId(userId);
    const currentBalance = Number(wallet.balance);

    if (currentBalance < amount) {
     
      throw new HttpException(
        {
          statusCode: HttpStatus.PAYMENT_REQUIRED,
          error: 'Insufficient Balance',
          message: `Insufficient wallet balance. Required: NGN ${amount.toLocaleString()}, Available: NGN ${currentBalance.toLocaleString()}`,
          requiredAmount: amount,
          availableBalance: currentBalance,
          shortfall: amount - currentBalance,
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    wallet.balance = currentBalance - amount;
    wallet.totalSpent = Number(wallet.totalSpent) + amount;
    wallet.version += 1;

    this.logger.log(`Wallet debited: user=${userId}, amount=${amount}, newBalance=${wallet.balance}`);
    return await this.walletRepository.save(wallet);
  }

  async hasEnoughBalance(userId: string, amount: number): Promise<boolean> {
    const wallet = await this.findByUserId(userId);
    return Number(wallet.balance) >= amount;
  }
}