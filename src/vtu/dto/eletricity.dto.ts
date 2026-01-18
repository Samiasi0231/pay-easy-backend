import { IsNotEmpty, IsString, IsNumber, Min, IsEnum } from 'class-validator';

enum MeterType {
  PREPAID = 'prepaid',
  POSTPAID = 'postpaid',
}

export class VerifyMeterDto {
  @IsNotEmpty()
  @IsString()
  disco: string;

  @IsNotEmpty()
  @IsString()
  meterNumber: string;

  @IsNotEmpty()
  @IsEnum(MeterType)
  meterType: MeterType;
}

export class PurchaseElectricityDto extends VerifyMeterDto {
  @IsNotEmpty()
  @IsNumber()
  @Min(500)
  amount: number;

  @IsNotEmpty()
  @IsString()
  phone: string;
}