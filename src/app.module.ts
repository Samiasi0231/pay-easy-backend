// ============================================
// src/app.module.ts
// Main application module (FIXED)
// ============================================
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { WalletModule } from './wallet/wallet.module';
import { TransactionsModule } from './transactions/transactions.module';
import { VtuModule } from './vtu/vtu.module';
import { PaymentModule } from './payment/payment.module';
import { User } from './users/entities/user.entity';
import { Wallet } from './wallet/entities/wallet.entity';
import { Transaction } from './transactions/entities/trancsactions.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const config = {
          type: 'mongodb' as const,
          url: configService.get<string>('MONGODB_URI'),
          database: configService.get<string>('DATABASE_NAME'),
          synchronize: configService.get<string>('NODE_ENV') !== 'production',
          logging: configService.get<string>('NODE_ENV') === 'development',
          entities: [User, Wallet, Transaction], 
          retryAttempts: 5,
          retryDelay: 5000,
        };

        
        console.log('\n🔧 Database Config Loaded');
        console.log('   MongoDB URI:', config.url ? '✅ Present' : '❌ MISSING');
        console.log('   Database:', config.database);
        console.log('   Environment:', configService.get<string>('NODE_ENV'));
        console.log('');

        return config;
      },
    }),

    // Feature modules
     ConfigModule.forRoot({ isGlobal: true }),
    AuthModule,
    UsersModule,
    WalletModule,
    TransactionsModule,
    VtuModule,
    PaymentModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}