import { Injectable, BadRequestException } from '@nestjs/common';
import { WalletService } from '../wallet/wallet.service';
import { TransactionsService } from '../transactions/transactions.service';
import { TransactionType, TransactionStatus } from '../transactions/entities/trancsactions.entity';
import axios from 'axios';

@Injectable()
export class VtuService {
  private readonly vtuApiUrl = process.env.VTU_API_URL;
  private readonly vtuApiKey = process.env.VTU_API_KEY;

  constructor(
    private walletService: WalletService,
    private transactionsService: TransactionsService,
  ) {}

  // ============== AIRTIME ==============

  async purchaseAirtime(userId: string, data: any) {
    const { network, phone, amount } = data;

    // Check wallet balance
    const hasBalance = await this.walletService.hasEnoughBalance(userId, amount);
    if (!hasBalance) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    // Create transaction
    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.AIRTIME,
      status: TransactionStatus.PROCESSING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${network.toUpperCase()} Airtime - ${phone}`,
      metadata: { network, phone },
    });

    try {
      // Call VTU provider API (example - replace with actual provider)
      const response = await this.callVtuProvider('airtime', {
        network,
        phone,
        amount,
        reference: transaction.reference,
      });

      if (response.status === 'success') {
        // Debit wallet
        await this.walletService.debit(userId, amount);

        // Update transaction
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        return {
          status: 'success',
          message: 'Airtime purchase successful',
          transaction: {
            id: transaction.id,
            reference: transaction.reference,
            amount,
            phone,
            network,
          },
        };
      } else {
        throw new Error(response.message || 'Purchase failed');
      }
    } catch (error) {
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw new BadRequestException(error.message || 'Airtime purchase failed');
    }
  }

  // ============== DATA ==============

  async getDataPlans(network: string) {
    // Mock data plans - replace with actual API call
    const plans = {
      mtn: [
        { id: 'MTN500MB', name: '500MB - 1 Day', price: 200, data: '500MB', validity: '1 Day' },
        { id: 'MTN1GB', name: '1GB - 7 Days', price: 300, data: '1GB', validity: '7 Days' },
        { id: 'MTN2GB', name: '2GB - 30 Days', price: 1000, data: '2GB', validity: '30 Days' },
        { id: 'MTN5GB', name: '5GB - 30 Days', price: 1500, data: '5GB', validity: '30 Days' },
      ],
      glo: [
        { id: 'GLO1GB', name: '1.5GB - 7 Days', price: 500, data: '1.5GB', validity: '7 Days' },
        { id: 'GLO3GB', name: '3.5GB - 14 Days', price: 1000, data: '3.5GB', validity: '14 Days' },
      ],
      airtel: [
        { id: 'ART1GB', name: '1GB - 7 Days', price: 500, data: '1GB', validity: '7 Days' },
        { id: 'ART3GB', name: '3GB - 30 Days', price: 1200, data: '3GB', validity: '30 Days' },
      ],
      '9mobile': [
        { id: '9MB1GB', name: '1GB - 30 Days', price: 500, data: '1GB', validity: '30 Days' },
      ],
    };

    return plans[network] || [];
  }

  async purchaseData(userId: string, data: any) {
    const { network, phone, planId, amount } = data;

    // Check wallet balance
    const hasBalance = await this.walletService.hasEnoughBalance(userId, amount);
    if (!hasBalance) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    // Create transaction
    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.DATA,
      status: TransactionStatus.PROCESSING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${network.toUpperCase()} Data - ${phone}`,
      metadata: { network, phone, planId },
    });

    try {
      // Call VTU provider API
      const response = await this.callVtuProvider('data', {
        network,
        phone,
        planId,
        amount,
        reference: transaction.reference,
      });

      if (response.status === 'success') {
        // Debit wallet
        await this.walletService.debit(userId, amount);

        // Update transaction
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        return {
          status: 'success',
          message: 'Data purchase successful',
          transaction: {
            id: transaction.id,
            reference: transaction.reference,
            amount,
            phone,
            network,
          },
        };
      } else {
        throw new Error(response.message || 'Purchase failed');
      }
    } catch (error) {
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw new BadRequestException(error.message || 'Data purchase failed');
    }
  }

  // ============== ELECTRICITY ==============

  async verifyMeter(disco: string, meterNumber: string, meterType: string) {
    try {
      // Mock verification - replace with actual API
      const response = await this.callVtuProvider('electricity/verify', {
        disco,
        meterNumber,
        meterType,
      });

      if (response.status === 'success') {
        return {
          status: 'success',
          customerName: response.data?.customerName || 'John Doe',
          address: response.data?.address || '123 Main Street, Lagos',
          meterNumber,
          disco,
        };
      } else {
        throw new Error(response.message || 'Meter verification failed');
      }
    } catch (error) {
      throw new BadRequestException(error.message || 'Meter verification failed');
    }
  }

  async purchaseElectricity(userId: string, data: any) {
    const { disco, meterNumber, meterType, amount, phone } = data;

    // Check wallet balance
    const hasBalance = await this.walletService.hasEnoughBalance(userId, amount);
    if (!hasBalance) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    // Create transaction
    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.ELECTRICITY,
      status: TransactionStatus.PROCESSING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${disco} - ${meterNumber}`,
      metadata: { disco, meterNumber, meterType, phone },
    });

    try {
      // Call VTU provider API
      const response = await this.callVtuProvider('electricity', {
        disco,
        meterNumber,
        meterType,
        amount,
        phone,
        reference: transaction.reference,
      });

      if (response.status === 'success') {
        // Debit wallet
        await this.walletService.debit(userId, amount);

        // Update transaction with token
        const updatedTransaction = await this.transactionsService.findById(transaction.id);
        updatedTransaction.metadata = {
          ...updatedTransaction.metadata,
          token: response.data?.token || '1234-5678-9012-3456',
        };

        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        return {
          status: 'success',
          message: 'Electricity purchase successful',
          token: response.data?.token || '1234-5678-9012-3456',
          transaction: {
            id: transaction.id,
            reference: transaction.reference,
            amount,
            meterNumber,
            disco,
          },
        };
      } else {
        throw new Error(response.message || 'Purchase failed');
      }
    } catch (error) {
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw new BadRequestException(error.message || 'Electricity purchase failed');
    }
  }

  // ============== CABLE TV ==============

  async verifySmartCard(provider: string, smartCardNumber: string) {
    try {
      // Mock verification - replace with actual API
      const response = await this.callVtuProvider('cable/verify', {
        provider,
        smartCardNumber,
      });

      if (response.status === 'success') {
        return {
          status: 'success',
          customerName: response.data?.customerName || 'John Doe',
          currentPackage: response.data?.currentPackage || 'DSTV Compact',
          smartCardNumber,
          provider,
        };
      } else {
        throw new Error(response.message || 'Smart card verification failed');
      }
    } catch (error) {
      throw new BadRequestException(error.message || 'Smart card verification failed');
    }
  }

  async getCablePackages(provider: string) {
    // Mock packages - replace with actual API call
    const packages = {
      dstv: [
        { id: 'DSTV_COMPACT', name: 'DSTV Compact', price: 10500, duration: '1 Month' },
        { id: 'DSTV_PREMIUM', name: 'DSTV Premium', price: 24500, duration: '1 Month' },
      ],
      gotv: [
        { id: 'GOTV_JINJA', name: 'GOtv Jinja', price: 2700, duration: '1 Month' },
        { id: 'GOTV_MAX', name: 'GOtv Max', price: 5700, duration: '1 Month' },
      ],
      startimes: [
        { id: 'ST_BASIC', name: 'Startimes Basic', price: 2100, duration: '1 Month' },
        { id: 'ST_SMART', name: 'Startimes Smart', price: 2900, duration: '1 Month' },
      ],
    };

    return packages[provider] || [];
  }

  async purchaseCable(userId: string, data: any) {
    const { provider, smartCardNumber, packageId, amount } = data;

    // Check wallet balance
    const hasBalance = await this.walletService.hasEnoughBalance(userId, amount);
    if (!hasBalance) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    // Create transaction
    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.CABLE,
      status: TransactionStatus.PROCESSING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${provider.toUpperCase()} - ${smartCardNumber}`,
      metadata: { provider, smartCardNumber, packageId },
    });

    try {
      // Call VTU provider API
      const response = await this.callVtuProvider('cable', {
        provider,
        smartCardNumber,
        packageId,
        amount,
        reference: transaction.reference,
      });

      if (response.status === 'success') {
        // Debit wallet
        await this.walletService.debit(userId, amount);

        // Update transaction
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        return {
          status: 'success',
          message: 'Cable subscription successful',
          transaction: {
            id: transaction.id,
            reference: transaction.reference,
            amount,
            smartCardNumber,
            provider,
          },
        };
      } else {
        throw new Error(response.message || 'Purchase failed');
      }
    } catch (error) {
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw new BadRequestException(error.message || 'Cable purchase failed');
    }
  }

  // ============== HELPER METHOD ==============

  private async callVtuProvider(endpoint: string, data: any) {
    try {
      // This is a mock implementation
      // Replace with actual VTU provider API calls
      
      // Example for real implementation:
      // const response = await axios.post(
      //   `${this.vtuApiUrl}/${endpoint}`,
      //   data,
      //   {
      //     headers: {
      //       'Authorization': `Bearer ${this.vtuApiKey}`,
      //       'Content-Type': 'application/json',
      //     },
      //   },
      // );
      // return response.data;

      // Mock successful response
      return {
        status: 'success',
        message: 'Operation successful',
        data: {
          customerName: 'John Doe',
          address: '123 Main Street, Lagos',
          currentPackage: 'DSTV Compact',
          token: `${Math.random().toString(36).substr(2, 4)}-${Math.random().toString(36).substr(2, 4)}-${Math.random().toString(36).substr(2, 4)}-${Math.random().toString(36).substr(2, 4)}`.toUpperCase(),
        },
      };
    } catch (error) {
      console.error('VTU Provider Error:', error);
      throw new BadRequestException('VTU service temporarily unavailable');
    }
  }
}