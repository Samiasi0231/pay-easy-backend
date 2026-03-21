// ============================================
// src/payment/payment.service.ts (UPDATED)
// Add these methods to your EXISTING PaymentService
// Keep all existing methods unchanged
// ============================================

import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PaystackService } from './services/paystack.service';
import { FlutterwaveService } from './services/flutterwave.service';
import { WalletService } from '../wallet/wallet.service';
import { TransactionsService } from '../transactions/transactions.service';
import { TransactionType, TransactionStatus } from '../transactions/entities/trancsactions.entity';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private paystackService: PaystackService,
    private flutterwaveService: FlutterwaveService,
    private walletService: WalletService,
    private transactionsService: TransactionsService,
  ) {}

  // ============================================
  // EXISTING METHODS - KEEP UNCHANGED
  // ============================================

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

  // ============================================
  // NEW METHODS - FOR WEBHOOK AUTO-APPROVAL
  // ============================================

  /**
   * Auto-credit wallet from webhook
   * Called automatically when payment provider sends webhook
   */
  async autoApprovePayment(reference: string): Promise<{
    success: boolean;
    message: string;
    userId?: string;
    amount?: number;
  }> {
    try {
      this.logger.log(`Auto-approving payment: ${reference}`);

      // Find transaction
      const transaction = await this.transactionsService.findByReference(reference);

      if (!transaction) {
        this.logger.warn(`Transaction not found for auto-approval: ${reference}`);
        return {
          success: false,
          message: 'Transaction not found',
        };
      }

      // Skip if already processed
      if (transaction.status === TransactionStatus.SUCCESS) {
        this.logger.log(`Transaction already approved: ${reference}`);
        return {
          success: true,
          message: 'Payment already approved',
          userId: transaction.userId,
          amount: transaction.amount,
        };
      }

      // Get user ID
      const userId = transaction.userId;
      const amount = transaction.amount;

      // Credit wallet
      await this.walletService.credit(userId, amount);

      // Update transaction
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.SUCCESS,
      );

      this.logger.log(
        `✅ Payment auto-approved: ${reference} | User: ${userId} | Amount: ${amount}`,
      );

      return {
        success: true,
        message: 'Payment auto-approved successfully',
        userId,
        amount,
      };
    } catch (error) {
      this.logger.error(`Failed to auto-approve payment ${reference}:`, error);

      // Try to mark transaction as failed
      try {
        const transaction = await this.transactionsService.findByReference(reference);
        if (transaction) {
          await this.transactionsService.updateStatus(
            transaction.id,
            TransactionStatus.FAILED,
            error.message,
          );
        }
      } catch (updateError) {
        this.logger.error('Failed to update transaction status:', updateError);
      }

      return {
        success: false,
        message: error.message || 'Failed to auto-approve payment',
      };
    }
  }

  /**
   * Mark payment as failed from webhook
   * Called when payment provider sends failed notification
   */
  async approveFailedPayment(reference: string, errorMessage: string): Promise<void> {
    try {
      this.logger.log(`Marking payment as failed: ${reference}`);

      const transaction = await this.transactionsService.findByReference(reference);

      if (!transaction) {
        this.logger.warn(`Transaction not found: ${reference}`);
        return;
      }

      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        errorMessage,
      );

      this.logger.log(`Payment marked as failed: ${reference}`);
    } catch (error) {
      this.logger.error(`Failed to mark payment as failed: ${error.message}`);
    }
  }

  /**
   * Get transaction by reference
   * Used by webhooks to find transaction
   */
  async getTransactionByReference(reference: string): Promise<any> {
    return await this.transactionsService.findByReference(reference);
  }

  /**
   * Get transaction by ID
   * Used by frontend to check status
   */
  async getTransactionById(id: string): Promise<any> {
    return await this.transactionsService.findById(id);
  }
}