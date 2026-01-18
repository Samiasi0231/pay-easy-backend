import { Module, forwardRef } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { PaystackService } from './services/paystack.service';
import { FlutterwaveService } from './services/flutterwave.service';
import { WalletModule } from '../wallet/wallet.module';
import { TransactionsModule } from '../transactions/transactions.module';

@Module({
  imports: [
    forwardRef(() => WalletModule),
    TransactionsModule,
  ],
  providers: [PaymentService, PaystackService, FlutterwaveService],
  exports: [PaymentService],
})
export class PaymentModule {}