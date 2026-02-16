import { IsOptional, IsString, IsEmail, Matches } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @Matches(/^0[789][01]\d{8}$/)
  phone?: string;

  @IsOptional()
  @IsString()
  avatar?: string;
}