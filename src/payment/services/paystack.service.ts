import { Injectable, BadRequestException } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class PaystackService {
  private readonly apiUrl = 'https://api.paystack.co';
  private readonly secretKey = process.env.PAYSTACK_SECRET_KEY;

  async initializeTransaction(email: string, amount: number, reference: string) {
    try {
      const response = await axios.post(
        `${this.apiUrl}/transaction/initialize`,
        {
          email,
          amount: amount * 100, // Convert to kobo
          reference,
          callback_url: `${process.env.FRONTEND_URL}/wallet/verify`,
        },
        {
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
            'Content-Type': 'application/json',
          },
        },
      );

      return {
        authorizationUrl: response.data.data.authorization_url,
        reference: response.data.data.reference,
        accessCode: response.data.data.access_code,
      };
    } catch (error) {
      throw new BadRequestException(
        error.response?.data?.message || 'Failed to initialize payment',
      );
    }
  }

  async verifyTransaction(reference: string) {
    try {
      const response = await axios.get(
        `${this.apiUrl}/transaction/verify/${reference}`,
        {
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
          },
        },
      );

      const data = response.data.data;

      return {
        status: data.status === 'success' ? 'success' : 'failed',
        amount: data.amount / 100, // Convert from kobo
        reference: data.reference,
        paidAt: data.paid_at,
        channel: data.channel,
      };
    } catch (error) {
      throw new BadRequestException(
        error.response?.data?.message || 'Failed to verify payment',
      );
    }
  }

  async listTransactions(page: number = 1, perPage: number = 50) {
    try {
      const response = await axios.get(
        `${this.apiUrl}/transaction?page=${page}&perPage=${perPage}`,
        {
          headers: {
            Authorization: `Bearer ${this.secretKey}`,
          },
        },
      );

      return response.data.data;
    } catch (error) {
      throw new BadRequestException('Failed to fetch transactions');
    }
  }
}