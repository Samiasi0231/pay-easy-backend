import { IsNotEmpty, IsString, IsNumber, Matches } from 'class-validator';

export class PurchaseDataDto {
  @IsNotEmpty()
  @IsString()
  network: string;

  @IsNotEmpty()
  @IsString()
  @Matches(/^0[789][01]\d{8}$/)
  phone: string;

  @IsNotEmpty()
  @IsString()
  planId: string;

  @IsNotEmpty()
  @IsNumber()
  amount: number;
}