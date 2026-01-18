import { Entity, Column, ObjectIdColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { ObjectId } from 'mongodb';

@Entity('wallets')
export class Wallet {
  @ObjectIdColumn()
  _id: ObjectId;

  @Column()
  userId: string;

  @Column({ type: 'decimal', default: 0 })
  balance: number;

  @Column({ type: 'decimal', default: 0 })
  totalDeposits: number;

  @Column({ type: 'decimal', default: 0 })
  totalSpent: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  get id(): string {
    return this._id.toHexString();
  }
}




// // ============================================
// // src/wallet/entities/wallet.entity.ts
// // Wallet entity (CORRECTED FOR MONGODB)
// // ============================================
// import { Entity, Column, ObjectIdColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
// import { ObjectId } from 'mongodb';

// @Entity('wallets')
// export class Wallet {
//   @ObjectIdColumn()
//   _id: ObjectId;

//   @Column()
//   userId: string;

//   @Column() // Remove type: 'decimal'
//   balance: number;

//   @Column() // Remove type: 'decimal'
//   totalDeposits: number;

//   @Column() // Remove type: 'decimal'
//   totalSpent: number;

//   @CreateDateColumn()
//   createdAt: Date;

//   @UpdateDateColumn()
//   updatedAt: Date;

//   get id(): string {
//     return this._id.toHexString();
//   }
// }