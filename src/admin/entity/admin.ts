// ============================================
// src/admin/entities/admin.entity.ts
// ============================================
import {
  Entity,
  ObjectIdColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { ObjectId } from 'mongodb';
import * as bcrypt from 'bcrypt';

export enum AdminRole {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  SUPPORT = 'support',
}

export enum AdminStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
}

@Entity({ name: 'admins' })
export class Admin {
  @ObjectIdColumn()
  _id: ObjectId;

  @Column()
  firstName: string;

  @Column()
  lastName: string;

  @Column({ unique: true })
  email: string;

  @Column({ select: false })
  password: string;

  @Column({ type: 'string', default: AdminRole.SUPPORT })
  role: AdminRole;

  @Column({ type: 'string', default: AdminStatus.ACTIVE })
  status: AdminStatus;

  @Column({ nullable: true, select: false, default: null })
  refreshToken: string | null;

  @Column({ nullable: true, select: false, default: null })
  refreshTokenExpiresAt: Date | null;

  @Column({ nullable: true, select: false, default: null })
  passwordResetToken: string | null;

  @Column({ nullable: true, select: false, default: null })
  passwordResetExpiresAt: Date | null;

  @Column({ default: 0 })
  failedLoginAttempts: number;

  @Column({ nullable: true, default: null })
  lockedUntil: Date | null;

  @Column({ nullable: true, default: null })
  lastLoginAt: Date | null;

  @Column({ nullable: true, default: null })
  lastLoginIp: string | null;

  @Column({ nullable: true, default: null })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // ── Hooks ──────────────────────────────────────────────────────
  @BeforeInsert()
  @BeforeUpdate()
  async hashPassword() {
    // Only hash if password field has been set/changed and isn't already hashed
    if (this.password && !this.password.startsWith('$2b$')) {
      this.password = await bcrypt.hash(this.password, 12);
    }
  }

  // ── Instance helpers ───────────────────────────────────────────
  async validatePassword(plain: string): Promise<boolean> {
    return bcrypt.compare(plain, this.password);
  }

  isLocked(): boolean {
    return this.lockedUntil !== null && new Date(this.lockedUntil) > new Date();
  }

  get fullName(): string {
    return `${this.firstName} ${this.lastName}`;
  }
}