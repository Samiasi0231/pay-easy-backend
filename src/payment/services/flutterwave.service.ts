import { Injectable, BadRequestException } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class FlutterwaveService {
  private readonly apiUrl = 'https://api.flutterwave.com/v3';
  private readonly secretKey = process.env.FLUTTERWAVE_SECRET_KEY;

  async initializeTransaction(
    email: string,
    amount: number,
    reference: string,
    name: string,
  ) {
    try {
      const response = await axios.post(
        `${this.apiUrl}/payments`,
        {
          tx_ref: reference,
          amount: amount,
          currency: 'NGN',
          redirect_url: `${process.env.FRONTEND_URL}/wallet/verify`,
          customer: {
            email,
            name,
          },
          customizations: {
            title: 'PayEasy Wallet Top-up',
            description: 'Fund your PayEasy wallet',
            logo: '',
          },
        },
        {
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
            'Content-Type': 'application/json',
          },
        },
      );

      return {
        authorizationUrl: response.data.data.link,
        reference: reference,
      };
    } catch (error) {
      throw new BadRequestException(
        error.response?.data?.message || 'Failed to initialize payment',
      );
    }
  }

  async verifyTransaction(transactionId: string) {
    try {
      const response = await axios.get(
        `${this.apiUrl}/transactions/${transactionId}/verify`,
        {
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
          },
        },
      );

      const data = response.data.data;

      return {
        status: data.status === 'successful' ? 'success' : 'failed',
        amount: data.amount,
        reference: data.tx_ref,
        paidAt: data.created_at,
        channel: data.payment_type,
      };
    } catch (error) {
      throw new BadRequestException(
        error.response?.data?.message || 'Failed to verify payment',
      );
    }
  }
}