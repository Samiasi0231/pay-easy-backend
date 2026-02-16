import { Injectable, NotFoundException, ConflictException, Logger  } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ObjectId } from 'mongodb';
import { User } from './entities/user.entity';
import { UpdateUserDto } from './dto/update-user.dto';


@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {}


  async create(userData: Partial<User>): Promise<User> {
    // Check if email already exists
    const existingEmail = await this.usersRepository.findOne({
      where: { email: userData.email },
    });

    if (existingEmail) {
      throw new ConflictException('Email already exists');
    }

    // Check if phone already exists
    const existingPhone = await this.usersRepository.findOne({
      where: { phone: userData.phone },
    });

    if (existingPhone) {
      throw new ConflictException('Phone number already exists');
    }

    const user = this.usersRepository.create(userData);
    return await this.usersRepository.save(user);
  }

 async findById(id: string): Promise<User> {
  this.logger.debug(`Querying database for user ID: ${id}`);
  
  const user = await this.usersRepository.findOne({
    where: { _id: new ObjectId(id) } as any,
  });
  
  if (!user) {
    this.logger.warn(`User not found: ${id}`);
    throw new NotFoundException('User not found');
  }
  
 this.logger.debug(`User found successfully`);
  return user;
}

  async findByEmail(email: string): Promise<User> {
    return await this.usersRepository.findOne({
      where: { email },
      select: ['_id', 'fullName', 'email', 'phone', 'password', 'isActive'],
    });
  }

  async findByPhone(phone: string): Promise<User> {
    return await this.usersRepository.findOne({
      where: { phone },
    });
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);

    // Check if email is being changed and already exists
    if (updateUserDto.email && updateUserDto.email !== user.email) {
      const existingEmail = await this.usersRepository.findOne({
        where: { email: updateUserDto.email },
      });

      if (existingEmail) {
        throw new ConflictException('Email already exists');
      }
    }
    if (updateUserDto.phone && updateUserDto.phone !== user.phone) {
      const existingPhone = await this.usersRepository.findOne({
        where: { phone: updateUserDto.phone },
      });

      if (existingPhone) {
        throw new ConflictException('Phone number already exists');
      }
    }

    Object.assign(user, updateUserDto);
    return await this.usersRepository.save(user);
  }

  async updatePassword(id: string, hashedPassword: string): Promise<void> {
    await this.usersRepository.update(
      { _id: new ObjectId(id) } as any,
      { password: hashedPassword },
    );
  }
}