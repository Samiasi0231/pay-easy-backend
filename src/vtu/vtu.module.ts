import { Module } from '@nestjs/common';
import { VtuService } from './vtu.service';
import { VTPassClientService } from './vtupass-client.service';
import { VtuController } from './vtu.controller';
import { WalletModule } from '../wallet/wallet.module';
import { TransactionsModule } from '../transactions/transactions.module';

@Module({
  imports: [WalletModule, TransactionsModule],
  controllers: [VtuController],
  providers: [VtuService , VTPassClientService],
  exports: [VtuService, VTPassClientService],
})
export class VtuModule {}
