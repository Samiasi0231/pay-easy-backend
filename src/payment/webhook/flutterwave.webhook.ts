// ============================================
// src/payment/webhooks/flutterwave.webhook.ts
// Flutterwave Webhook Handler
// Works with your existing FlutterwaveService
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

@Controller('webhooks/flutterwave')
export class FlutterwaveWebhookController {
  private readonly logger = new Logger(FlutterwaveWebhookController.name);

  constructor(private paymentService: PaymentService) {}

  @Post('verify')
  async handleWebhook(@Req() request: RawBodyRequest<Request>) {
    try {
      const signature = request.headers['verificationhash'] as string;
      const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;

      // Verify signature
      if (!this.verifyFlutterwaveSignature(request.rawBody, signature, secretKey)) {
        this.logger.warn('❌ Invalid Flutterwave webhook signature');
        throw new BadRequestException('Invalid webhook signature');
      }

      const event = request.body;
      this.logger.log(`📥 Flutterwave webhook received: ${event.event}`);

      // Handle different event types
      if (event.event === 'charge.completed') {
        const { tx_ref, status } = event.data;

        // Only auto-approve if status is successful
        if (status === 'successful') {
          // Auto-approve payment
          const result = await this.paymentService.autoApprovePayment(tx_ref);

          if (result.success) {
            this.logger.log(`✅ Flutterwave: Auto-approved ${tx_ref}`);
          }
        }
      } else if (event.event === 'charge.failed') {
        const { tx_ref, processor_response } = event.data;

        // Mark as failed
        await this.paymentService.approveFailedPayment(
          tx_ref,
          `Flutterwave: ${processor_response}`,
        );

        this.logger.log(`❌ Flutterwave: Marked ${tx_ref} as failed`);
      }

      // Return 200 OK to Flutterwave
      return { success: true };
    } catch (error) {
      this.logger.error('Webhook processing error:', error);
      
      return { success: false };
    }
  }

  private verifyFlutterwaveSignature(
    rawBody: Buffer,
    signature: string,
    secretKey: string,
  ): boolean {
    if (!secretKey || !signature) {
      return false;
    }

    const hash = crypto
      .createHmac('sha256', secretKey)
      .update(rawBody)
      .digest('hex');

    return hash === signature;
  }
}