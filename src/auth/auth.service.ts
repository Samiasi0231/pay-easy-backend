import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { WalletService } from '../wallet/wallet.service';
import { RegisterDto } from './dot/register.dot';
import { LoginDto } from './dot/login.dot';
import { ChangePasswordDto } from './dot/chnage-password.dot';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private walletService: WalletService,
    private jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto) {
    // Hash password
    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    // Create user
    const user = await this.usersService.create({
      ...registerDto,
      password: hashedPassword,
    });

    // Create wallet for user
    await this.walletService.create(user.id);

    // Generate JWT token
    const token = this.generateToken(user);

    const { password, ...userWithoutPassword } = user as any;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  async login(loginDto: LoginDto) {
    // Find user by email
    const user = await this.usersService.findByEmail(loginDto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check password
    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if user is active
    if (!user.isActive) {
      throw new UnauthorizedException('Account is deactivated');
    }

    // Generate JWT token
    const token = this.generateToken(user);

    const { password, ...userWithoutPassword } = user as any;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    // Get user with password
    const user = await this.usersService.findByEmail(
      (await this.usersService.findById(userId)).email,
    );

    // Verify current password
    const isPasswordValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password,
    );

    if (!isPasswordValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(
      changePasswordDto.newPassword,
      10,
    );

    // Update password
    await this.usersService.updatePassword(userId, hashedPassword);

    return { message: 'Password changed successfully' };
  }

  private generateToken(user: any): string {
    const payload = {
      sub: user._id.toHexString(),
      email: user.email,
      phone: user.phone,
    };

    return this.jwtService.sign(payload);
  }
}
