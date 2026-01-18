import { Injectable, BadRequestException } from '@nestjs/common';
import { PaystackService } from './services/paystack.service';
import { FlutterwaveService } from './services/flutterwave.service';
import { WalletService } from '../wallet/wallet.service';
import { TransactionsService } from '../transactions/transactions.service';
import { TransactionType, TransactionStatus } from '../transactions/entities/trancsactions.entity';

@Injectable()
export class PaymentService {
  constructor(
    private paystackService: PaystackService,
    private flutterwaveService: FlutterwaveService,
    private walletService: WalletService,
    private transactionsService: TransactionsService,
  ) {}

  async initializePayment(
    userId: string,
    email: string,
    amount: number,
    paymentMethod: string = 'paystack',
  ) {
    // Create pending transaction
    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.WALLET_TOPUP,
      status: TransactionStatus.PENDING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: 'Wallet top-up',
    });

    let paymentData;

    if (paymentMethod === 'flutterwave') {
      paymentData = await this.flutterwaveService.initializeTransaction(
        email,
        amount,
        transaction.reference,
        email.split('@')[0],
      );
    } else {
      // Default to Paystack
      paymentData = await this.paystackService.initializeTransaction(
        email,
        amount,
        transaction.reference,
      );
    }

    return {
      ...paymentData,
      transactionId: transaction.id,
      amount,
    };
  }

  async verifyPayment(reference: string, userId: string) {
    // Find transaction
    const transaction = await this.transactionsService.findByReference(reference);

    if (!transaction) {
      throw new BadRequestException('Transaction not found');
    }

    if (transaction.userId !== userId) {
      throw new BadRequestException('Unauthorized');
    }

    if (transaction.status === TransactionStatus.SUCCESS) {
      return {
        status: 'success',
        message: 'Payment already verified',
        transaction,
      };
    }

    try {
      // Verify with payment gateway (try Paystack first, then Flutterwave)
      let verificationResult;
      
      try {
        verificationResult = await this.paystackService.verifyTransaction(reference);
      } catch (error) {
        // If Paystack fails, try Flutterwave
        verificationResult = await this.flutterwaveService.verifyTransaction(reference);
      }

      if (verificationResult.status === 'success') {
        // Credit wallet
        await this.walletService.credit(userId, verificationResult.amount);

        // Update transaction status
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        return {
          status: 'success',
          message: 'Payment verified successfully',
          amount: verificationResult.amount,
        };
      } else {
        // Update transaction as failed
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.FAILED,
          'Payment verification failed',
        );

        throw new BadRequestException('Payment verification failed');
      }
    } catch (error) {
      // Update transaction as failed
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw error;
    }
  }
}