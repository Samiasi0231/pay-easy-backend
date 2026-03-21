// ============================================
// src/config/vtpass.config.ts
// VTPass Configuration - Test & Live Support
// Production-Ready Version
// ============================================

export enum VTPassEnvironment {
  TEST = 'test',
  LIVE = 'live',
}

export interface VTPassConfig {
  baseUrl: string;
  email: string;
  password: string;
  publicKey: string;
  secretKey: string;
  environment: VTPassEnvironment;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
}

export const getVTPassConfig = (): VTPassConfig => {
  // ✅ Protect against invalid environment values
  const environment =
    process.env.VTPASS_ENVIRONMENT === VTPassEnvironment.LIVE
      ? VTPassEnvironment.LIVE
      : VTPassEnvironment.TEST;

  const config: Record<VTPassEnvironment, VTPassConfig> = {
    [VTPassEnvironment.TEST]: {
      baseUrl: 'https://sandbox.vtpass.com/api',
      email: process.env.VTPASS_TEST_EMAIL || '',
      password: process.env.VTPASS_TEST_PASSWORD || '',
      publicKey: process.env.VTPASS_TEST_PUBLIC_KEY || '',
      secretKey: process.env.VTPASS_TEST_SECRET_KEY || '',
      environment: VTPassEnvironment.TEST,
      timeout: 30000,
      retryAttempts: 3,
      retryDelay: 2000,
    },

    [VTPassEnvironment.LIVE]: {
      baseUrl: 'https://api.vtpass.com/api',
      email: process.env.VTPASS_LIVE_EMAIL || '',
      password: process.env.VTPASS_LIVE_PASSWORD || '',
      publicKey: process.env.VTPASS_LIVE_PUBLIC_KEY || '',
      secretKey: process.env.VTPASS_LIVE_SECRET_KEY || '',
      environment: VTPassEnvironment.LIVE,
      timeout: 30000,
      retryAttempts: 3,
      retryDelay: 2000,
    },
  };

  const selectedConfig = config[environment];

  // ✅ Validate ALL required credentials
  if (
    !selectedConfig.email ||
    !selectedConfig.password ||
    !selectedConfig.publicKey ||
    !selectedConfig.secretKey
  ) {
    throw new Error(
      `VTPass credentials not fully configured for ${environment} environment. ` +
        `Please set EMAIL, PASSWORD, PUBLIC_KEY and SECRET_KEY in your .env file`
    );
  }

  return selectedConfig;
};

// ============================================
// Additional Constants
// ============================================

export const vtpassConfig = {
  NETWORKS: {
    MTN: 'mtn',
    GLO: 'glo',
    AIRTEL: 'airtel',
    '9MOBILE': '9mobile',
  } as const,

  DISCOS: {
    PHED: 'phed',
    EEDC: 'eedc',
    KEDCO: 'kedco',
    IKEDC: 'ikedc',
    EKEDC: 'ekedc',
    BEDC: 'bedc',
    JED: 'jed',
    UME: 'ume',
  } as const,

  CABLE_PROVIDERS: {
    DSTV: 'dstv',
    GOTV: 'gotv',
    STARTIMES: 'startimes',
  } as const,

  // VTPass uses a single /pay endpoint
  ENDPOINTS: {
    PAY: '/pay',
    VERIFY_TRANSACTION: '/query/transaction/status',
    GET_SERVICES: '/services',
    GET_PLANS: '/service/fetch',
  } as const,

  STATUS: {
    SUCCESS: 'delivered',
    PENDING: 'processing',
    FAILED: 'failed',
  } as const,
};
