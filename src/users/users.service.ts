import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MongoRepository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { User } from './entities/user.entity';
import { UpdateUserDto } from './dto/update-user.dto';
import { CloudinaryService } from '../cloudinary/cloudinary.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private usersRepository: MongoRepository<User>,
  private readonly cloudinaryService: CloudinaryService,
  ) {}

  async create(userData: Partial<User>): Promise<User> {
    const [existingEmail, existingPhone] = await Promise.all([
      this.usersRepository.findOne({ where: { email: userData.email } as any }),
      this.usersRepository.findOne({ where: { phone: userData.phone } as any }),
    ]);
    if (existingEmail) throw new ConflictException('An account with this email already exists');
    if (existingPhone) throw new ConflictException('An account with this phone number already exists');

    const user = this.usersRepository.create(userData);
    const saved = await this.usersRepository.save(user);
    this.logger.log(`New user created: ${saved.id}`);
    return saved;
  }

  async findById(id: string): Promise<User> {
    if (!ObjectId.isValid(id)) {
      throw new NotFoundException('User not found');
    }

    this.logger.debug(`Looking up user: ${id}`);

    const results = await this.usersRepository
      .aggregate([
        { $match: { _id: new ObjectId(id) } },
        {
          $project: {
            _id: 1,
            fullName: 1,
            email: 1,
            phone: 1,
            password: 1,
            isActive: 1,
            isEmailVerified: 1,
            isPhoneVerified: 1,
            avatar: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        },
      ])
      .toArray() as any[];

    if (!results[0]) {
      this.logger.warn(`User not found: ${id}`);
      throw new NotFoundException('User not found');
    }

    return results[0];
  }

  async findByEmail(email: string): Promise<User | null> {
    const results = await this.usersRepository
      .aggregate([
        { $match: { email } },
        {
          $project: {
            _id: 1,
            fullName: 1,
            email: 1,
            phone: 1,
            password: 1,
            isActive: 1,
            isEmailVerified: 1,
            isPhoneVerified: 1,
          },
        },
      ])
      .toArray() as any[];

    return results[0] ?? null;
  }

  // ── NEW: same as findByEmail but also returns OTP fields ──────────────────
  async findByEmailWithOtp(email: string): Promise<User | null> {
    const results = await this.usersRepository
      .aggregate([
        { $match: { email } },
        {
          $project: {
            _id: 1,
            fullName: 1,
            email: 1,
            phone: 1,
            password: 1,
            isActive: 1,
            isEmailVerified: 1,
            emailOtp: 1,
            emailOtpExpires: 1,
          },
        },
      ])
      .toArray() as any[];

    return (results[0] as User) ?? null;
  }

  async findByPhone(phone: string): Promise<User | null> {
    return await this.usersRepository.findOne({ where: { phone } as any });
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { _id: new ObjectId(id) } as any,
    });
    if (!user) throw new NotFoundException('User not found');

    if (updateUserDto.email && updateUserDto.email !== user.email) {
      const existing = await this.usersRepository.findOne({
        where: { email: updateUserDto.email } as any,
      });
      if (existing) throw new ConflictException('Email already in use');
    }

    if (updateUserDto.phone && updateUserDto.phone !== user.phone) {
      const existing = await this.usersRepository.findOne({
        where: { phone: updateUserDto.phone } as any,
      });
      if (existing) throw new ConflictException('Phone number already in use');
    }

    Object.assign(user, updateUserDto);
    return await this.usersRepository.save(user);
  }

  async updatePassword(id: string, hashedPassword: string): Promise<void> {
    await this.usersRepository.updateOne(
      { _id: new ObjectId(id) },
      { $set: { password: hashedPassword } },
    );
    this.logger.log(`Password updated for user: ${id}`);
  }

  // ── NEW: save hashed OTP + expiry ─────────────────────────────────────────
  async saveOtp(userId: string, hashedOtp: string, expires: Date): Promise<void> {
    await this.usersRepository.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { emailOtp: hashedOtp, emailOtpExpires: expires } },
    );
  }

  // ── NEW: mark email verified + clear OTP ──────────────────────────────────
  async markEmailVerified(userId: string): Promise<void> {
    await this.usersRepository.updateOne(
      { _id: new ObjectId(userId) },
      {
        $set: {
          isEmailVerified: true,
          emailOtp: null,
          emailOtpExpires: null,
        },
      },
    );
  }

 async uploadAvatar(userId: string, file: Express.Multer.File): Promise<string> {
    const user = await this.usersRepository.findOne({
      where: { _id: new ObjectId(userId) } as any,
    });
    if (!user) throw new NotFoundException('User not found');

    // Delete old avatar from Cloudinary if exists
    if (user.avatar) {
      await this.cloudinaryService.deleteImage(user.avatar).catch(() => {
        this.logger.warn(`Could not delete old avatar for user: ${userId}`);
      });
    }

    // Upload new image to Cloudinary
    const imageUrl = await this.cloudinaryService.uploadImage(file); // ← swap

    await this.usersRepository.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { avatar: imageUrl } },
    );

    this.logger.log(`Avatar updated for user: ${userId}`);
    return imageUrl;
  }
}


