import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import * as path from 'path';

export const databaseConfig: TypeOrmModuleOptions = {
  type: 'mongodb',
  url: process.env.MONGODB_URI,
  database: process.env.DATABASE_NAME,
  synchronize: process.env.NODE_ENV !== 'production',
  logging: process.env.NODE_ENV === 'development',
  entities: [path.join(__dirname, '/../**/*.entity{.ts,.js}')],
  retryAttempts: 5,
  retryDelay: 5000,
  
  // Add these SSL options
  ssl: false,
  extra: {
    tlsInsecure: true, // Only for development!
  },
};

// Debug logging
console.log('🔧 TypeORM Config Loaded');
console.log('   MongoDB URI:', process.env.MONGODB_URI ? '✅ Present' : '❌ MISSING');
console.log('   Database:', process.env.DATABASE_NAME);
console.log('   URI scheme:', process.env.MONGODB_URI?.split('://')[0] || 'N/A');
