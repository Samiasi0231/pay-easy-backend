import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { WalletModule } from '@/wallet/wallet.module';
import { UsersModule } from '@/users/users.module';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { BrevoMailService} from '../brevo-mail-service/brevo-mail.service'
import { Module } from '@nestjs/common';
import { JwtStrategy } from './strategies/jwt.strategy';  
@Module({
  imports: [
    UsersModule,
    WalletModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRES_IN'),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, BrevoMailService],
  exports: [AuthService],
})
export class AuthModule {}
