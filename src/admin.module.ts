// ============================================
// src/admin/admin.module.ts
// ============================================
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';


import { Admin } from './admin/entity/admin'
import { AdminAuthController } from './admin/admin-auth/admin-auth.controller';
import { AdminAuthService } from './admin/admin-auth/admin-auth.service';
import { AdminController } from './admin/admin.controller';
import { AdminService } from './admin/admin.service';
import { AdminJwtStrategy } from './admin/admin-strategy/admin-jwt.strategy';
import { AdminJwtAuthGuard } from './admin/admin-guard/admin-jwt-auth.guard';
import { AdminRolesGuard } from './admin/admin-guard/admin-roles.guard';


import { WalletModule } from './wallet/wallet.module';
import { TransactionsModule } from './transactions/transactions.module';


import { User } from './users/entities/user.entity';
import { Transaction } from './transactions/entities/trancsactions.entity';
import { Wallet } from './wallet/entities/wallet.entity';

@Module({
  imports: [
    ConfigModule,
    PassportModule,

    // Admin has its own JWT module with its own secret —
    // completely separate from the user JWT module
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('ADMIN_JWT_SECRET'),
        signOptions: {
          expiresIn: config.get<string>('ADMIN_JWT_EXPIRES_IN') ?? '15m',
        },
      }),
    }),

    // Register Admin entity + shared entities needed for aggregations
    TypeOrmModule.forFeature([Admin, User, Transaction, Wallet]),

    WalletModule,        
    TransactionsModule,  
  ],

  controllers: [
    AdminAuthController, 
    AdminController,     
  ],

  providers: [
    AdminAuthService,
    AdminService,
    AdminJwtStrategy,
    AdminJwtAuthGuard,
    AdminRolesGuard,
  ],

  exports: [AdminAuthService, AdminService],
})
export class AdminModule {}