
import {
  Injectable,
  BadRequestException,
  Logger,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import axios, { AxiosInstance, AxiosError } from 'axios';
import { getVTPassConfig, vtpassConfig } from '../config/vtpass.config';

export interface VTPassResponse<T = any> {
  code: string;
  status: string;
  message: string;
  response_description?: string;
  request_id?: string;
  data?: T;
  content?: {
    errors?: any;
    transactions?: {
      status: string;
      product_name: string;
      unique_element: string;
      unit_price: number;
      quantity: number;
      service_verification?: string;
      channel: string;
      commission: number;
      total_amount: number;
      discount?: any;
      type: string;
      email: string;
      phone: string;
      name?: string;
      convinience_fee: number;
      amount: number;
      platform: string;
      method: string;
      transactionId: string;
    };
  };
}

export interface VTPassError {
  code: string;
  status: string;
  message: string;
  response_description?: string;
  errors?: Record<string, string[]>;
}

@Injectable()
export class VTPassClientService {
  private readonly logger = new Logger(VTPassClientService.name);
  private axiosInstance: AxiosInstance;
  private config = getVTPassConfig();

  constructor() {
    this.initializeAxiosInstance();
  }

  private initializeAxiosInstance(): void {
    const basicAuth = Buffer.from(
      `${this.config.email}:${this.config.password}`,
    ).toString('base64');

    this.axiosInstance = axios.create({
      baseURL: this.config.baseUrl,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Basic ${basicAuth}`,
      },
    });

    this.axiosInstance.interceptors.request.use((request) => {
      this.logger.debug(
        `VTPass → ${request.method?.toUpperCase()} ${request.url}`,
      );
      return request;
    });

    this.axiosInstance.interceptors.response.use(
      (response) => {
        this.logger.debug(
          `VTPass ← ${response.status} | code: ${response.data?.code}`,
        );
        return response;
      },
      (error) => this.handleAxiosError(error),
    );

    this.logger.log(
      `✅ VTPass Client ready [${this.config.environment}] → ${this.config.baseUrl}`,
    );
  }

  async getServices(): Promise<any> {
    const response = await this.axiosInstance.get<VTPassResponse>(
      vtpassConfig.ENDPOINTS.GET_SERVICES,
    );
    return response.data.data;
  }

  async getPlans(serviceID: string): Promise<any> {
    const response = await this.axiosInstance.get<VTPassResponse>(
      `${vtpassConfig.ENDPOINTS.GET_PLANS}?serviceID=${encodeURIComponent(serviceID)}`,
    );
    return response.data.data;
  }

  async purchaseAirtime(
    phone: string,
    serviceID: string,
    amount: number,
    requestId: string,
  ): Promise<VTPassResponse> {
    this.logger.log(`Airtime: ${serviceID} → ${phone} → NGN${amount} [${requestId}]`);
    const response = await this.axiosInstance.post<VTPassResponse>(
      vtpassConfig.ENDPOINTS.PAY,
      { serviceID, phone, amount, request_id: requestId },
    );
    return response.data;
  }

  async purchaseData(
    phone: string,
    serviceID: string,
    variationCode: string,
    requestId: string,
  ): Promise<VTPassResponse> {
    this.logger.log(`Data: ${serviceID} → ${phone} → plan:${variationCode} [${requestId}]`);
    const response = await this.axiosInstance.post<VTPassResponse>(
      vtpassConfig.ENDPOINTS.PAY,
      { serviceID, phone, variation_code: variationCode, request_id: requestId },
    );
    return response.data;
  }

  async verifyMeter(serviceID: string, billersCode: string): Promise<VTPassResponse> {
    const response = await this.axiosInstance.get<VTPassResponse>(
      `${vtpassConfig.ENDPOINTS.GET_PLANS}?serviceID=${encodeURIComponent(serviceID)}&billersCode=${encodeURIComponent(billersCode)}`,
    );
    return response.data;
  }

  async purchaseElectricity(
    serviceID: string,
    billersCode: string,
    amount: number,
    phone: string,
    requestId: string,
  ): Promise<VTPassResponse> {
    this.logger.log(`Electricity: ${serviceID} → meter:${billersCode} → NGN${amount} [${requestId}]`);
    const response = await this.axiosInstance.post<VTPassResponse>(
      vtpassConfig.ENDPOINTS.PAY,
      { serviceID, billersCode, amount, phone, request_id: requestId },
    );
    return response.data;
  }

  async verifySmartCard(serviceID: string, billersCode: string): Promise<VTPassResponse> {
    const response = await this.axiosInstance.get<VTPassResponse>(
      `${vtpassConfig.ENDPOINTS.GET_PLANS}?serviceID=${encodeURIComponent(serviceID)}&billersCode=${encodeURIComponent(billersCode)}`,
    );
    return response.data;
  }

  async purchaseCable(
    serviceID: string,
    billersCode: string,
    variationCode: string,
    amount: number,
    phone: string,
    requestId: string,
  ): Promise<VTPassResponse> {
    this.logger.log(`Cable: ${serviceID} → card:${billersCode} → plan:${variationCode} [${requestId}]`);
    const response = await this.axiosInstance.post<VTPassResponse>(
      vtpassConfig.ENDPOINTS.PAY,
      { serviceID, billersCode, variation_code: variationCode, amount, phone, request_id: requestId },
    );
    return response.data;
  }

  async checkTransactionStatus(requestId: string): Promise<VTPassResponse> {
    const response = await this.axiosInstance.get<VTPassResponse>(
      `${vtpassConfig.ENDPOINTS.VERIFY_TRANSACTION}?request_id=${encodeURIComponent(requestId)}`,
    );
    return response.data;
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.getServices();
      return true;
    } catch {
      return false;
    }
  }

  private handleAxiosError(error: AxiosError<VTPassError>): never {
    if (!error.response) {
      this.logger.error(`VTPass network error: ${error.message}`);
      throw new ServiceUnavailableException(
        'VTPass service is temporarily unavailable. Please try again shortly.',
      );
    }

    const { status, data } = error.response;
    const errorData = data as VTPassError;

    this.logger.error(
      `VTPass HTTP ${status}: code=${errorData?.code}, msg=${errorData?.message}, desc=${errorData?.response_description}`,
    );

    if (status === 401) {
      // ✅ 503 here — this is our config problem, not the user's problem
      throw new ServiceUnavailableException(
        'Payment service authentication failed. Please try again later.',
      );
    }

    // ✅ Map VTPass error codes to meaningful messages
    switch (String(errorData?.code)) {
      case '200':
        // VTPass code 200 = insufficient balance ON VTPASS side (our operator balance)
        throw new ServiceUnavailableException(
          'Service temporarily unavailable due to provider balance. Please try again later.',
        );
      case '1':
        throw new BadRequestException(errorData.message || 'Invalid request');
      case '101':
        throw new BadRequestException(
          errorData.message || 'Transaction failed. Please verify the details and try again.',
        );
      default:
        throw new HttpException(
          {
            statusCode: HttpStatus.BAD_GATEWAY,
            error: 'Provider Error',
            message:
              errorData?.response_description ||
              errorData?.message ||
              'VTPass encountered an error. Please try again.',
          },
          HttpStatus.BAD_GATEWAY,
        );
    }
  }
}