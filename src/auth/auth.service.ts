import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { WalletService } from '../wallet/wallet.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/chnage-password.dto';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private walletService: WalletService,
    private jwtService: JwtService,
  ) {}

  // ---------------- Register ----------------
  async register(registerDto: RegisterDto) {
    // Hash password
    const hashedPassword = await bcrypt.hash(registerDto.password, 10);

    // Create user
    const user = await this.usersService.create({
      ...registerDto,
      password: hashedPassword,
    });

    // Create wallet
    await this.walletService.create(user._id.toString()); 

    // Generate JWT token
    const token = this.generateToken(user);

    const { password, ...userWithoutPassword } = user as any;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  // ---------------- Login ----------------
  async login(loginDto: LoginDto) {
    const user = await this.usersService.findByEmail(loginDto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(loginDto.password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is deactivated');
    }

    const token = this.generateToken(user);
    const { password, ...userWithoutPassword } = user as any;

    return {
      user: userWithoutPassword,
      token,
    };
  }

  // ---------------- Change Password ----------------
  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    // Fetch user directly by _id
    const user = await this.usersService.findById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Verify current password
    const isPasswordValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password,
    );

    if (!isPasswordValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    // Hash new password
    const hashedPassword = await bcrypt.hash(changePasswordDto.newPassword, 10);

    // Update password
    await this.usersService.updatePassword(userId, hashedPassword);

    return { message: 'Password changed successfully' };
  }

  // ---------------- Generate JWT ----------------
  private generateToken(user: any): string {
    const payload = {
      sub: user._id.toString(), 
      email: user.email,
      phone: user.phone,
    };

    return this.jwtService.sign(payload);
  }
}
