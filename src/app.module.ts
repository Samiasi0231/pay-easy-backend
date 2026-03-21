import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AdminModule } from './admin.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { WalletModule } from './wallet/wallet.module';
import { TransactionsModule } from './transactions/transactions.module';
import { VtuModule } from './vtu/vtu.module';
import { PaymentModule } from './payment/payment.module';
import { Admin } from './admin/entity/admin';
import { User } from './users/entities/user.entity';
import { Wallet } from './wallet/entities/wallet.entity';
import { Transaction } from './transactions/entities/trancsactions.entity';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import { ResponseInterceptor } from './common/interceptor/response.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // ✅ Global rate limiting: 100 requests per minute per IP
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const isProduction = configService.get<string>('NODE_ENV') === 'production';

        return {
          type: 'mongodb' as const,
          url: configService.get<string>('MONGODB_URI'),
          database: configService.get<string>('DATABASE_NAME'),
          // ✅ FIXED: NEVER synchronize in production — risk of data loss
          synchronize: !isProduction,
          logging: !isProduction,
          entities: [ Admin,User, Wallet, Transaction],
          retryAttempts: 5,
          retryDelay: 5000,
          useUnifiedTopology: true,
        };
      },
    }),
 AdminModule,
    AuthModule,
    UsersModule,
    WalletModule,
    TransactionsModule,
    VtuModule,
    PaymentModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
   
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    }, 
  ],
})
export class AppModule {}