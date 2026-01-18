import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello() {
    return {
      message: 'Welcome to PayEasy API',
      version: '1.0.0',
      documentation: '/api/docs',
      endpoints: {
        auth: '/api/auth',
        users: '/api/users',
        wallet: '/api/wallet',
        transactions: '/api/transactions',
        vtu: '/api/vtu',
      },
    };
  }
}