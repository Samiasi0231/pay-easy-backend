import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { Wallet } from './entities/wallet.entity';

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(Wallet)
    private walletRepository: Repository<Wallet>,
  ) {}

  async create(userId: string): Promise<Wallet> {
    const wallet = this.walletRepository.create({
      userId,
      balance: 0,
      totalDeposits: 0,
      totalSpent: 0,
    });

    return await this.walletRepository.save(wallet);
  }

  async findByUserId(userId: string): Promise<Wallet> {
    const wallet = await this.walletRepository.findOne({
      where: { userId } as any,
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }

    return wallet;
  }

  async getBalance(userId: string): Promise<{ balance: number }> {
    const wallet = await this.findByUserId(userId);
    return { balance: Number(wallet.balance) };
  }

  async credit(userId: string, amount: number): Promise<Wallet> {
    const wallet = await this.findByUserId(userId);

    wallet.balance = Number(wallet.balance) + amount;
    wallet.totalDeposits = Number(wallet.totalDeposits) + amount;

    return await this.walletRepository.save(wallet);
  }

  async debit(userId: string, amount: number): Promise<Wallet> {
    const wallet = await this.findByUserId(userId);

    if (Number(wallet.balance) < amount) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    wallet.balance = Number(wallet.balance) - amount;
    wallet.totalSpent = Number(wallet.totalSpent) + amount;

    return await this.walletRepository.save(wallet);
  }

  async hasEnoughBalance(userId: string, amount: number): Promise<boolean> {
    const wallet = await this.findByUserId(userId);
    return Number(wallet.balance) >= amount;
  }
}