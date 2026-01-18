// ============================================
// src/transactions/entities/transaction.entity.ts
// Transaction entity (CORRECTED FOR MONGODB)
// ============================================
import { Entity, Column, ObjectIdColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { ObjectId } from 'mongodb';

export enum TransactionType {
  AIRTIME = 'airtime',
  DATA = 'data',
  ELECTRICITY = 'electricity',
  CABLE = 'cable',
  WALLET_TOPUP = 'wallet_topup',
  WALLET_WITHDRAWAL = 'wallet_withdrawal',
}

export enum TransactionStatus {
  SUCCESS = 'success',
  PENDING = 'pending',
  FAILED = 'failed',
  PROCESSING = 'processing',
}

@Entity('transactions')
export class Transaction {
  @ObjectIdColumn()
  _id: ObjectId;

  @Column()
  userId: string;

  @Column()
  reference: string;

  @Column() // Remove type: 'enum' for MongoDB
  type: TransactionType;

  @Column() // Remove type: 'enum' for MongoDB
  status: TransactionStatus;

  @Column() // Remove type: 'decimal' for MongoDB
  amount: number;

  @Column() // Remove type: 'decimal' for MongoDB
  fee: number;

  @Column() // Remove type: 'decimal' for MongoDB
  totalAmount: number;

  @Column() // type: 'object' works, or just remove it
  metadata: {
    network?: string;
    phone?: string;
    planId?: string;
    disco?: string;
    meterNumber?: string;
    meterType?: string;
    token?: string;
    provider?: string;
    smartCardNumber?: string;
    packageId?: string;
    customerName?: string;
    address?: string;
  };

  @Column({ nullable: true })
  description: string;

  @Column({ nullable: true })
  providerReference: string;

  @Column({ nullable: true })
  errorMessage: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  get id(): string {
    return this._id.toHexString();
  }
}