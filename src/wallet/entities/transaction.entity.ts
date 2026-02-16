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

  @Column() // Remove type: 'enum'
  type: TransactionType;

  @Column() // Remove type: 'enum' and default
  status: TransactionStatus = TransactionStatus.PENDING; // Set default in TypeScript

  @Column() // Remove type: 'decimal'
  amount: number;

  @Column() // Remove type: 'decimal'
  fee: number = 0; // Set default in TypeScript

  @Column() // Remove type: 'decimal'
  totalAmount: number;

  @Column(() => Object) // Change to this for metadata
  metadata?: {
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
  description?: string;

  @Column({ nullable: true })
  providerReference?: string;

  @Column({ nullable: true })
  errorMessage?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  get id(): string {
    return this._id.toHexString();
  }
}