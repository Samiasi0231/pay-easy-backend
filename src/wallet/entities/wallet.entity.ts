import {
  Entity,
  Column,
  ObjectIdColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ObjectId } from 'mongodb';

@Entity('wallets')
export class Wallet {
  @ObjectIdColumn()
  _id: ObjectId;
  @Column()
  userId: string;
  @Column({ default: 0 })
  balance: number = 0;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  ledgerBalance: number;

  @Column({ default: 0 })
availableBalance: number = 0;

  @Column({ default: 0 })
  totalDeposits: number = 0;

  @Column({ default: 0 })
  totalSpent: number = 0;

  @Column({ default: 0 })
  version: number = 0;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  get id(): string {
    return this._id.toHexString();
  }
}