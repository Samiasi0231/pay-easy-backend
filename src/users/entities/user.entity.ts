
import {
  Entity,
  Column,
  ObjectIdColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ObjectId } from 'mongodb';

@Entity('users')
export class User {
  @ObjectIdColumn()
  _id: ObjectId;

  @Column()
  fullName: string;

  @Column()
  email: string;

  @Column()
  phone: string;

  
  @Column({ select: false })
  password: string;

  @Column()
  isActive: boolean = true;

  @Column()
  isEmailVerified: boolean = false;

  @Column()
  isPhoneVerified: boolean = false;

  @Column({ nullable: true })
  avatar?: string;

  @Column({ nullable: true })
  resetPasswordToken?: string;

  @Column({ nullable: true })
  resetPasswordExpires?: Date;

  @Column({ nullable: true })
  walletCreatedAt?: Date;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'string', nullable: true })
emailOtp: string | null

@Column({ type: 'date', nullable: true })
emailOtpExpires: Date | null

  @UpdateDateColumn()
  updatedAt: Date;

  get id(): string {
    return this._id.toHexString();
  }
}