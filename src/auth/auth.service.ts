import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { UsersService } from '../users/users.service';
import { WalletService } from '../wallet/wallet.service';
import { BrevoMailService } from '../brevo-mail-service/brevo-mail.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/chnage-password.dto';

const OTP_EXPIRES_MINUTES = 10;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private walletService: WalletService,
    private jwtService: JwtService,
    private mailService: BrevoMailService,
  ) {}

  async register(registerDto: RegisterDto) {
    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    const user = await this.usersService.create({
      ...registerDto,
      password: hashedPassword,
      isEmailVerified: false,
    });

    await this.sendOtp(user._id.toString(), user.email, user.fullName);

    const { password, ...userWithoutPassword } = user as any;

    return {
      message: 'Account created. Please check your email for a verification code.',
      email: user.email,
      user: userWithoutPassword,
    };
  }

  async verifyOtp(email: string, otp: string) {
    const user = await this.usersService.findByEmailWithOtp(email);

    if (!user) {
      throw new NotFoundException('Account not found.');
    }

    if (user.isEmailVerified) {
      const token = this.generateToken(user);
      const { password, emailOtp, emailOtpExpires, ...safe } = user as any;
      return { message: 'Already verified.', user: safe, token };
    }

    if (!user.emailOtp) {
      throw new BadRequestException('No verification code found. Please request a new one.');
    }

    if (new Date(user.emailOtpExpires) < new Date()) {
      throw new BadRequestException('Verification code has expired. Please request a new one.');
    }

    const hashedInput = crypto.createHash('sha256').update(otp.trim()).digest('hex');
    const isValid = crypto.timingSafeEqual(
      Buffer.from(hashedInput),
      Buffer.from(user.emailOtp),
    );

    if (!isValid) {
      throw new BadRequestException('Incorrect verification code. Please try again.');
    }

    await this.usersService.markEmailVerified(user._id.toString());
    await this.walletService.create(user._id.toString());

    const token = this.generateToken(user);
    const { password, emailOtp, emailOtpExpires, ...safe } = user as any;

    return { message: 'Email verified successfully.', user: safe, token };
  }

  async resendOtp(email: string) {
    const user = await this.usersService.findByEmailWithOtp(email);

    if (!user) throw new NotFoundException('Account not found.');
    if (user.isEmailVerified) throw new BadRequestException('Email is already verified.');

    if (user.emailOtpExpires) {
      const otpAge = OTP_EXPIRES_MINUTES * 60 * 1000;
      const sentAt = new Date(user.emailOtpExpires).getTime() - otpAge;
      const secondsSinceSent = (Date.now() - sentAt) / 1000;

      if (secondsSinceSent < OTP_RESEND_COOLDOWN_SECONDS) {
        const waitSeconds = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - secondsSinceSent);
        throw new BadRequestException(
          `Please wait ${waitSeconds} second(s) before requesting a new code.`,
        );
      }
    }

    await this.sendOtp(user._id.toString(), user.email, user.fullName);
    return { message: 'A new verification code has been sent to your email.' };
  }

  async login(loginDto: LoginDto) {
    const user = await this.usersService.findByEmail(loginDto.email);
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const isPasswordValid = await bcrypt.compare(loginDto.password, user.password);
    if (!isPasswordValid) throw new UnauthorizedException('Invalid credentials');

    if (!user.isActive) throw new UnauthorizedException('Account is deactivated');

    if (!user.isEmailVerified) {
      await this.sendOtp(user._id.toString(), user.email, user.fullName);
      throw new UnauthorizedException('EMAIL_NOT_VERIFIED');
    }

    const token = this.generateToken(user);
    const { password, ...userWithoutPassword } = user as any;
    return { user: userWithoutPassword, token };
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const isPasswordValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password,
    );
    if (!isPasswordValid) throw new BadRequestException('Current password is incorrect');

    const hashedPassword = await bcrypt.hash(changePasswordDto.newPassword, 10);
    await this.usersService.updatePassword(userId, hashedPassword);
    return { message: 'Password changed successfully' };
  }

  private async sendOtp(userId: string, email: string, fullName: string): Promise<void> {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');
    const expires = new Date(Date.now() + OTP_EXPIRES_MINUTES * 60 * 1000);

    await this.usersService.saveOtp(userId, hashedOtp, expires);
    await this.mailService.sendOtpEmail(email, fullName, otp);
  }

  private generateToken(user: any): string {
    return this.jwtService.sign({
      sub: user._id.toString(),
      email: user.email,
      phone: user.phone,
    });
  }
}