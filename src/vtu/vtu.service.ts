// ============================================
// src/vtu/services/vtu.service.ts
// ============================================
import {
  Injectable,
  BadRequestException,
  Logger,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { WalletService } from '../wallet/wallet.service';
import { TransactionsService } from '../transactions/transactions.service';
import {
  TransactionType,
  TransactionStatus,
} from '../transactions/entities/trancsactions.entity';
import { VTPassClientService } from './vtupass-client.service';
import { vtpassConfig } from '../config/vtpass.config';

export interface AirtimeResponse {
  status: string;
  message: string;
  transaction: {
    id: string;
    reference: string;
    amount: number;
    phone: string;
    network: string;
  };
}

export interface DataResponse {
  status: string;
  message: string;
  transaction: {
    id: string;
    reference: string;
    amount: number;
    phone: string;
    network: string;
    plan: string;
  };
}

@Injectable()
export class VtuService {
  private readonly logger = new Logger(VtuService.name);

  constructor(
    private walletService: WalletService,
    private transactionsService: TransactionsService,
    private vtpassClient: VTPassClientService,
  ) {
    this.logger.log('✅ VTU Service initialized with VTPass integration');
  }

  // ============== AIRTIME ==============

  async purchaseAirtime(userId: string, data: any): Promise<AirtimeResponse> {
    const { network, phone, amount } = data;

    this.logger.log(`Airtime request - Network: ${network}, Phone: ${phone}, Amount: ${amount}`);

    this.validatePhoneNumber(phone);
    this.validateNetwork(network);
    this.validateAmount(amount, 50, 'airtime');

    // ✅ Create the transaction record FIRST (in PENDING state)
    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.AIRTIME,
      status: TransactionStatus.PENDING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${network.toUpperCase()} Airtime - ${phone}`,
      metadata: { network, phone },
    });

    // ✅ FIXED RACE CONDITION: Debit wallet BEFORE calling VTPass.
    //    If debit throws (insufficient funds), we never reach VTPass.
    //    If VTPass fails after debit, we refund below.
    try {
      await this.walletService.debit(userId, amount);
    } catch (error) {
      // Mark transaction as failed if wallet debit itself fails
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );
      throw error; // Re-throw the 402 Insufficient Balance error
    }

    // ✅ Now update to PROCESSING now that money is reserved
    await this.transactionsService.updateStatus(
      transaction.id,
      TransactionStatus.PROCESSING,
    );

    try {
      const serviceID = this.getNetworkServiceId(network, 'airtime');
      this.logger.log(`Using VTPass serviceID: ${serviceID}`);

      const vtpassResponse = await this.vtpassClient.purchaseAirtime(
        phone,
        serviceID,
        amount,
        transaction.reference,
      );

      const isSuccess = this.isVTPassSuccess(vtpassResponse);

      if (isSuccess) {
        // FIX 1: updateStatus only accepts (id, status, errorMessage?) — removed extra providerReference arg
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        this.logger.log(`✅ Airtime purchase successful: ${transaction.reference}`);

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
        throw new Error(
          vtpassResponse.response_description ||
            vtpassResponse.message ||
            'Airtime purchase failed',
        );
      }
    } catch (error) {
      // ✅ REFUND: VTPass failed after wallet was debited — give the money back
      this.logger.warn(`Refunding NGN${amount} to user ${userId} due to: ${error.message}`);
      await this.walletService.credit(userId, amount);

      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      this.logger.error(`❌ Airtime purchase failed: ${error.message}`);

      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_GATEWAY,
          error: 'Purchase Failed',
          message: error.message || 'Airtime purchase failed. Your wallet has been refunded.',
          refunded: true,
          reference: transaction.reference,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  // ============== DATA ==============

  async getDataPlans(network: string): Promise<any> {
    try {
      this.validateNetwork(network);
      const serviceID = this.getNetworkServiceId(network, 'data');
      const plans = await this.vtpassClient.getPlans(serviceID);

      if (!plans || Object.keys(plans).length === 0) {
        return this.getMockDataPlans(network);
      }

      return this.transformDataPlans(plans);
    } catch (error) {
      this.logger.warn(`Failed to fetch live data plans, using cached data: ${error.message}`);
      return this.getMockDataPlans(network);
    }
  }

  async purchaseData(userId: string, data: any): Promise<DataResponse> {
    const { network, phone, planId, amount } = data;

    this.logger.log(`Data request - Network: ${network}, Phone: ${phone}, Plan: ${planId}`);

    this.validatePhoneNumber(phone);
    this.validateNetwork(network);
    this.validateAmount(amount, 50, 'data');

    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.DATA,
      status: TransactionStatus.PENDING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${network.toUpperCase()} Data - ${phone}`,
      metadata: { network, phone, planId },
    });

    try {
      await this.walletService.debit(userId, amount);
    } catch (error) {
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );
      throw error;
    }

    await this.transactionsService.updateStatus(transaction.id, TransactionStatus.PROCESSING);

    try {
      const serviceID = this.getNetworkServiceId(network, 'data');

      const vtpassResponse = await this.vtpassClient.purchaseData(
        phone,
        serviceID,
        planId,
        transaction.reference,
      );

      if (this.isVTPassSuccess(vtpassResponse)) {
        // FIX 1 (same as airtime): removed extra providerReference arg
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        this.logger.log(`✅ Data purchase successful: ${transaction.reference}`);

        return {
          status: 'success',
          message: 'Data purchase successful',
          transaction: {
            id: transaction.id,
            reference: transaction.reference,
            amount,
            phone,
            network,
            plan: planId,
          },
        };
      } else {
        throw new Error(
          vtpassResponse.response_description || vtpassResponse.message || 'Data purchase failed',
        );
      }
    } catch (error) {
      this.logger.warn(`Refunding NGN${amount} to user ${userId}: ${error.message}`);
      await this.walletService.credit(userId, amount);

      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_GATEWAY,
          error: 'Purchase Failed',
          message: error.message || 'Data purchase failed. Your wallet has been refunded.',
          refunded: true,
          reference: transaction.reference,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  // ============== ELECTRICITY ==============

  async verifyMeter(disco: string, meterNumber: string, meterType: string): Promise<any> {
    try {
      this.validateMeterNumber(meterNumber);
      const serviceID = this.getDiscoServiceId(disco);
      const response = await this.vtpassClient.verifyMeter(serviceID, meterNumber);

      if (response.data) {
        return {
          status: 'success',
          customerName: response.data.customer_name || 'Unknown',
          address: response.data.customer_address || 'Unknown',
          meterNumber,
          disco,
          verified: true,
        };
      }

      throw new BadRequestException('Meter verification failed. Please check the meter number.');
    } catch (error) {
      this.logger.error(`❌ Meter verification failed: ${error.message}`);
      throw new BadRequestException(error.message || 'Meter verification failed');
    }
  }

  async purchaseElectricity(userId: string, data: any): Promise<any> {
    const { disco, meterNumber, meterType, amount, phone } = data;

    this.logger.log(`Electricity request - DISCO: ${disco}, Meter: ${meterNumber}`);

    // ✅ FIXED: phone is now required — no hardcoded fallback allowed
    this.validatePhoneNumber(phone);
    this.validateMeterNumber(meterNumber);
    this.validateAmount(amount, 500, 'electricity');

    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.ELECTRICITY,
      status: TransactionStatus.PENDING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${disco.toUpperCase()} Electricity - ${meterNumber}`,
      metadata: { disco, meterNumber, meterType, phone },
    });

    try {
      await this.walletService.debit(userId, amount);
    } catch (error) {
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );
      throw error;
    }

    await this.transactionsService.updateStatus(transaction.id, TransactionStatus.PROCESSING);

    try {
      const serviceID = this.getDiscoServiceId(disco);

      const vtpassResponse = await this.vtpassClient.purchaseElectricity(
        serviceID,
        meterNumber,
        amount,
        phone,
        transaction.reference,
      );

      if (this.isVTPassSuccess(vtpassResponse)) {
        const token =
          vtpassResponse.content?.transactions?.service_verification ||
          vtpassResponse.data?.token ||
          'Token will be delivered via SMS';

        // FIX 2: replaced non-existent updateStatusWithMetadata with standard updateStatus
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        this.logger.log(`✅ Electricity purchase successful: ${transaction.reference}`);

        return {
          status: 'success',
          message: 'Electricity purchase successful',
          token,
          transaction: {
            id: transaction.id,
            reference: transaction.reference,
            amount,
            meterNumber,
            disco,
          },
        };
      } else {
        throw new Error(
          vtpassResponse.response_description ||
            vtpassResponse.message ||
            'Electricity purchase failed',
        );
      }
    } catch (error) {
      this.logger.warn(`Refunding NGN${amount} to user ${userId}: ${error.message}`);
      await this.walletService.credit(userId, amount);

      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_GATEWAY,
          error: 'Purchase Failed',
          message: error.message || 'Electricity purchase failed. Your wallet has been refunded.',
          refunded: true,
          reference: transaction.reference,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  // ============== CABLE TV ==============

  async verifySmartCard(provider: string, smartCardNumber: string): Promise<any> {
    try {
      this.validateSmartCardNumber(smartCardNumber);
      const serviceID = this.getCableServiceId(provider);
      const response = await this.vtpassClient.verifySmartCard(serviceID, smartCardNumber);

      if (response.data) {
        return {
          status: 'success',
          customerName: response.data.customer_name || 'Unknown',
          currentPackage: response.data.subscription_type || 'Unknown',
          smartCardNumber,
          provider,
          verified: true,
        };
      }

      throw new BadRequestException('Smart card verification failed. Please check the card number.');
    } catch (error) {
      this.logger.error(`❌ Smart card verification failed: ${error.message}`);
      throw new BadRequestException(error.message || 'Smart card verification failed');
    }
  }

  async getCablePackages(provider: string): Promise<any> {
    try {
      const serviceID = this.getCableServiceId(provider);
      const packages = await this.vtpassClient.getPlans(serviceID);

      if (!packages || Object.keys(packages).length === 0) {
        return this.getMockCablePackages(provider);
      }

      return this.transformCablePackages(packages, provider);
    } catch (error) {
      this.logger.warn(`Failed to fetch live cable packages, using cached data: ${error.message}`);
      return this.getMockCablePackages(provider);
    }
  }

  async purchaseCable(userId: string, data: any): Promise<any> {
    const { provider, smartCardNumber, packageId, amount, phone } = data;

    this.logger.log(`Cable request - Provider: ${provider}, Smart Card: ${smartCardNumber}`);

    // ✅ FIXED: phone is now required — no hardcoded fallback
    this.validatePhoneNumber(phone);
    this.validateSmartCardNumber(smartCardNumber);
    this.validateAmount(amount, 1000, 'cable subscription');

    const transaction = await this.transactionsService.create({
      userId,
      type: TransactionType.CABLE,
      status: TransactionStatus.PENDING,
      amount,
      fee: 0,
      totalAmount: amount,
      description: `${provider.toUpperCase()} Cable - ${smartCardNumber}`,
      metadata: { provider, smartCardNumber, packageId, phone },
    });

    try {
      await this.walletService.debit(userId, amount);
    } catch (error) {
      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );
      throw error;
    }

    await this.transactionsService.updateStatus(transaction.id, TransactionStatus.PROCESSING);

    try {
      const serviceID = this.getCableServiceId(provider);

      const vtpassResponse = await this.vtpassClient.purchaseCable(
        serviceID,
        smartCardNumber,
        packageId,
        amount,
        phone,
        transaction.reference,
      );

      if (this.isVTPassSuccess(vtpassResponse)) {
        await this.transactionsService.updateStatus(
          transaction.id,
          TransactionStatus.SUCCESS,
        );

        this.logger.log(`✅ Cable purchase successful: ${transaction.reference}`);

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
        throw new Error(
          vtpassResponse.response_description ||
            vtpassResponse.message ||
            'Cable purchase failed',
        );
      }
    } catch (error) {
      this.logger.warn(`Refunding NGN${amount} to user ${userId}: ${error.message}`);
      await this.walletService.credit(userId, amount);

      await this.transactionsService.updateStatus(
        transaction.id,
        TransactionStatus.FAILED,
        error.message,
      );

      throw new HttpException(
        {
          statusCode: HttpStatus.BAD_GATEWAY,
          error: 'Purchase Failed',
          message: error.message || 'Cable subscription failed. Your wallet has been refunded.',
          refunded: true,
          reference: transaction.reference,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }


  /**
   * ✅ Centralised VTPass success check
   * VTPass uses code "000" for success; anything else is a failure.
   */
  private isVTPassSuccess(response: any): boolean {
    const code = String(response?.code ?? '');
    const desc = (response?.response_description || response?.status || '').toLowerCase();

    return (
      code === '000' ||
      desc === 'transaction successful' ||
      desc.includes('successfully')
    );
  }

  private validateAmount(amount: number, minimum: number, type: string): void {
    if (!amount || isNaN(amount) || amount <= 0) {
      throw new BadRequestException(`Invalid amount for ${type}`);
    }
    if (amount < minimum) {
      throw new BadRequestException(
        `Minimum ${type} amount is NGN ${minimum.toLocaleString()}`,
      );
    }
  }

  private validatePhoneNumber(phone: string): void {
    if (!phone) {
      throw new BadRequestException('Phone number is required');
    }
    // ✅ Accepts 0XXXXXXXXXX (11 digits, starts 070/080/081/090/091)
    const nigerianPhoneRegex = /^0[789][01]\d{8}$/;
    if (!nigerianPhoneRegex.test(phone)) {
      throw new BadRequestException(
        'Invalid Nigerian phone number. Expected format: 07012345678',
      );
    }
  }

  private validateMeterNumber(meterNumber: string): void {
    if (!meterNumber || meterNumber.trim().length < 6) {
      throw new BadRequestException('Invalid meter number');
    }
    // ✅ Basic sanitization — strip non-alphanumeric chars
    if (!/^[a-zA-Z0-9]+$/.test(meterNumber.trim())) {
      throw new BadRequestException('Meter number must contain only letters and numbers');
    }
  }

  private validateSmartCardNumber(smartCardNumber: string): void {
    if (!smartCardNumber || smartCardNumber.trim().length < 6) {
      throw new BadRequestException('Invalid smart card number');
    }
    if (!/^[a-zA-Z0-9]+$/.test(smartCardNumber.trim())) {
      throw new BadRequestException('Smart card number must contain only letters and numbers');
    }
  }

  private validateNetwork(network: string): void {
    const validNetworks = Object.values(vtpassConfig.NETWORKS);
    if (!validNetworks.includes(network as any)) {
      throw new BadRequestException(
        `Invalid network "${network}". Valid options: ${validNetworks.join(', ')}`,
      );
    }
  }

  private getNetworkServiceId(network: string, type: 'airtime' | 'data'): string {
    const net = network.toLowerCase();
    const vtpassNetworkName = net === '9mobile' ? 'etisalat' : net;
    return type === 'airtime' ? vtpassNetworkName : `${vtpassNetworkName}-data`;
  }

  private getDiscoServiceId(disco: string): string {
    const serviceMap: Record<string, string> = {
      phed: 'phed-electric',
      eedc: 'eedc-electric',
      kedco: 'kedco-electric',
      ikedc: 'ikedc-electric',
      ekedc: 'ekedc-electric',
      bedc: 'bedc-electric',
      jed: 'jed-electric',
      ume: 'ume-electric',
    };
    const mapped = serviceMap[disco.toLowerCase()];
    if (!mapped) throw new BadRequestException(`Unknown DISCO: ${disco}`);
    return mapped;
  }

  private getCableServiceId(provider: string): string {
    const serviceMap: Record<string, string> = {
      dstv: 'dstv',
      gotv: 'gotv',
      startimes: 'startimes',
    };
    const mapped = serviceMap[provider.toLowerCase()];
    if (!mapped) throw new BadRequestException(`Unknown cable provider: ${provider}`);
    return mapped;
  }

  private transformDataPlans(plans: any): any[] {
    const list = Array.isArray(plans) ? plans : Object.values(plans);
    return list.map((plan: any) => ({
      id: plan.variation_code || plan.code || plan.plan_code,
      name: plan.name || plan.variation_name || plan.plan_name,
      price: plan.variation_amount || plan.amount || plan.price,
      data: plan.plan_amount || '',
      validity: plan.validity || 'N/A',
    }));
  }

  private transformCablePackages(packages: any, provider: string): any[] {
    const list = Array.isArray(packages) ? packages : Object.values(packages);
    return list.map((pkg: any) => ({
      id: pkg.variation_code || pkg.code,
      name: pkg.name || pkg.variation_name,
      price: pkg.variation_amount || pkg.amount || pkg.price,
      duration: '1 Month',
    }));
  }

  private getMockDataPlans(network: string): any[] {
    const plans: Record<string, any[]> = {
      mtn: [
        { id: 'mtn-500mb-150', name: '500MB - 1 Day', price: 150, data: '500MB', validity: '1 Day' },
        { id: 'mtn-1gb-300', name: '1GB - 7 Days', price: 300, data: '1GB', validity: '7 Days' },
        { id: 'mtn-2gb-1000', name: '2GB - 30 Days', price: 1000, data: '2GB', validity: '30 Days' },
        { id: 'mtn-5gb-1500', name: '5GB - 30 Days', price: 1500, data: '5GB', validity: '30 Days' },
      ],
      glo: [
        { id: 'glo-1gb-500', name: '1.5GB - 7 Days', price: 500, data: '1.5GB', validity: '7 Days' },
        { id: 'glo-3gb-1000', name: '3.5GB - 14 Days', price: 1000, data: '3.5GB', validity: '14 Days' },
      ],
      airtel: [
        { id: 'airtel-1gb-500', name: '1GB - 7 Days', price: 500, data: '1GB', validity: '7 Days' },
        { id: 'airtel-3gb-1200', name: '3GB - 30 Days', price: 1200, data: '3GB', validity: '30 Days' },
      ],
      '9mobile': [
        { id: 'etisalat-1gb-500', name: '1GB - 30 Days', price: 500, data: '1GB', validity: '30 Days' },
      ],
    };
    return plans[network.toLowerCase()] || [];
  }

  private getMockCablePackages(provider: string): any[] {
    const packages: Record<string, any[]> = {
      dstv: [
        { id: 'dstv-compact', name: 'DSTV Compact', price: 10500, duration: '1 Month' },
        { id: 'dstv-premium', name: 'DSTV Premium', price: 24500, duration: '1 Month' },
      ],
      gotv: [
        { id: 'gotv-jinja', name: 'GOtv Jinja', price: 2700, duration: '1 Month' },
        { id: 'gotv-max', name: 'GOtv Max', price: 5700, duration: '1 Month' },
      ],
      startimes: [
        { id: 'startimes-basic', name: 'Startimes Basic', price: 2100, duration: '1 Month' },
        { id: 'startimes-smart', name: 'Startimes Smart', price: 2900, duration: '1 Month' },
      ],
    };
    return packages[provider.toLowerCase()] || [];
  }
}