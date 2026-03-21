import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Query,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { WalletService } from './wallet.service';
import { PaymentService } from '../payment/payment.service';
import { TransactionsService } from '../transactions/transactions.service';
import { TopupWalletDto } from './dto/topup-wallet.dot';
import { VerifyPaymentDto } from './dto/verify-payment.dot';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
    private readonly paymentService: PaymentService,
    private readonly transactionsService: TransactionsService,
  ) {}
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @Get('balance')
  async getBalance(@CurrentUser('userId') userId: string) {
    return await this.walletService.getBalance(userId);
  }

  @Post('topup')
  async topup(
    @CurrentUser('userId') userId: string,
    @CurrentUser('email') email: string,
    @Body() topupWalletDto: TopupWalletDto,
  ) {
    const paymentMethod = topupWalletDto.paymentMethod || 'paystack';

    const paymentData = await this.paymentService.initializePayment(
      userId,
      email,
      topupWalletDto.amount,
      paymentMethod,
    );

    return paymentData;
  }

  @Post('verify-payment')
  async verifyPayment(
    @CurrentUser('userId') userId: string,
    @Body() verifyPaymentDto: VerifyPaymentDto,
  ) {
    return await this.paymentService.verifyPayment(
      verifyPaymentDto.reference,
      userId,
    );
  }
  @Get('transactions')
  async getWalletTransactions(
    @CurrentUser('userId') userId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('type') type?: string,
  ) {
  
    const safeLimit = Math.min(limit, 100);

    return await this.transactionsService.findUserTransactions(userId, {
      page,
      limit: safeLimit,
      type: type as any,  
    });
  }
}