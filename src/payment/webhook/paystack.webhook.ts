// ============================================
// src/payment/webhooks/paystack.webhook.ts
// Paystack Webhook Handler
// Works with your existing PaystackService
// ============================================

import {
  Controller,
  Post,
  Body,
  BadRequestException,
  Logger,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import * as crypto from 'crypto';
import { PaymentService } from '../payment.service';

@Controller('webhooks/paystack')
export class PaystackWebhookController {
  private readonly logger = new Logger(PaystackWebhookController.name);

  constructor(private paymentService: PaymentService) {}

  @Post('verify')
  async handleWebhook(@Req() request: RawBodyRequest<Request>) {
    try {
      const signature = request.headers['x-paystack-signature'] as string;
      const secretKey = process.env.PAYSTACK_SECRET_KEY;

      // Verify signature
      if (!this.verifyPaystackSignature(request.rawBody, signature, secretKey)) {
        this.logger.warn('❌ Invalid Paystack webhook signature');
        throw new BadRequestException('Invalid webhook signature');
      }

      const event = request.body;
      this.logger.log(`📥 Paystack webhook received: ${event.event}`);

      // Handle different event types
      if (event.event === 'charge.success') {
        const { reference, amount } = event.data;

        // Auto-approve payment
        const result = await this.paymentService.autoApprovePayment(reference);

        if (result.success) {
          this.logger.log(`✅ Paystack: Auto-approved ${reference}`);
        }
      } else if (event.event === 'charge.failed') {
        const { reference, gateway_response } = event.data;

        // Mark as failed
        await this.paymentService.approveFailedPayment(
          reference,
          `Paystack: ${gateway_response}`,
        );

        this.logger.log(`❌ Paystack: Marked ${reference} as failed`);
      }

      // Return 200 OK to Paystack
      return { success: true };
    } catch (error) {
      this.logger.error('Webhook processing error:', error);
      // Still return 200 so Paystack doesn't retry
      return { success: false };
    }
  }

  /**
   * Verify Paystack webhook signature
   * Paystack uses HMAC-SHA512
   */
  private verifyPaystackSignature(
    rawBody: Buffer,
    signature: string,
    secretKey: string,
  ): boolean {
    if (!secretKey || !signature) {
      return false;
    }

    const hash = crypto
      .createHmac('sha512', secretKey)
      .update(rawBody)
      .digest('hex');

    return hash === signature;
  }
}