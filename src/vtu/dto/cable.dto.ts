import { IsNotEmpty, IsString, IsNumber } from 'class-validator';

export class VerifyCableDto {
  @IsNotEmpty()
  @IsString()
  provider: string; // dstv, gotv, startimes

  @IsNotEmpty()
  @IsString()
  smartCardNumber: string;
}

export class PurchaseCableDto extends VerifyCableDto {
  @IsNotEmpty()
  @IsString()
  packageId: string;

  @IsNotEmpty()
  @IsNumber()
  amount: number;
}