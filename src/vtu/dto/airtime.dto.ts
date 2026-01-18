import { IsNotEmpty, IsString, IsNumber, Min, Matches } from 'class-validator';

export class PurchaseAirtimeDto {
  @IsNotEmpty()
  @IsString()
  network: string; // mtn, glo, airtel, 9mobile

  @IsNotEmpty()
  @IsString()
  @Matches(/^0[789][01]\d{8}$/, {
    message: 'Phone number must be a valid Nigerian number',
  })
  phone: string;

  @IsNotEmpty()
  @IsNumber()
  @Min(50)
  amount: number;
}