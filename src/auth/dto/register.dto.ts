import { IsEmail, IsNotEmpty, IsString, MinLength, Matches } from 'class-validator';

export class RegisterDto {
  @IsNotEmpty()
  @IsString()
  @MinLength(3)
  fullName: string;

  @IsNotEmpty()
  @IsEmail()
  email: string;

  @IsNotEmpty()
  @IsString()
  @Matches(/^0[789][01]\d{8}$/, {
    message: 'Phone number must be a valid Nigerian number',
  })
  phone: string;

  @IsNotEmpty()
  @IsString()
  @MinLength(6)
  password: string;
}