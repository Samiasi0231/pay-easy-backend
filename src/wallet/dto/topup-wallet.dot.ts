import { IsNotEmpty, IsNumber, Min, IsOptional, IsString } from 'class-validator';

export class TopupWalletDto {
  @IsNotEmpty()
  @IsNumber()
  @Min(100)
  amount: number;

  @IsOptional()
  @IsString()
  paymentMethod?: string; // 'paystack' | 'flutterwave'
}