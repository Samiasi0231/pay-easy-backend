import {
  Entity,
  Column,
  ObjectIdColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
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
  PENDING = 'pending',
  PROCESSING = 'processing',
  SUCCESS = 'success',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

@Entity('transactions')
export class Transaction {
  @ObjectIdColumn()
  _id: ObjectId;

  @Column()
  userId: string;

  @Column()
  reference: string;

  @Column()
  type: TransactionType;

  @Column()
  status: TransactionStatus = TransactionStatus.PENDING;

  @Column()
  amount: number;

  @Column()
  fee: number = 0;

  @Column()
  totalAmount: number;

  @Column({ nullable: true })
  description?: string;

  // ✅ VTPass request_id — used to query status or reconcile with VTPass dashboard
  @Column({ nullable: true })
  providerReference?: string;

  @Column({ nullable: true })
  errorMessage?: string;

  @Column(() => Object)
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

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  get id(): string {
    return this._id.toHexString();
  }
}