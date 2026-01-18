import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { WalletModule } from './wallet/wallet.module';
import { TransactionsModule } from './transactions/transactions.module';
import { VtuModule } from './vtu/vtu.module';
import { PaymentModule } from './payment/payment.module';
import { databaseConfig } from './config/config.database.config';

@Module({
  imports: [
    // Config module - load environment variables
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // TypeORM module - MongoDB configuration
    TypeOrmModule.forRoot(databaseConfig),

    // Feature modules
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
