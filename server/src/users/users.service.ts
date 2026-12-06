import {
    Injectable,
    ConflictException,
    NotFoundException,
    BadRequestException,
    Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import bcrypt from 'bcrypt';
import { User } from './user.entity.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserRole } from '../common/enums.js';

@Injectable()
export class UsersService {
    private readonly logger = new Logger(UsersService.name);

    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    async findByEmail(email: string, includePassword = false): Promise<User | null> {
        const query = this.userRepository
            .createQueryBuilder('user')
            .where('LOWER(user.email) = LOWER(:email)', { email: email.trim() });

        if (includePassword) {
            query.addSelect('user.passwordHash');
        }

        return query.getOne();
    }

    async findById(id: string): Promise<User | null> {
        return this.userRepository.findOne({ where: { id } });
    }

    async findAll(): Promise<User[]> {
        return this.userRepository.find({
            order: { createdAt: 'ASC' },
        });
    }

    async create(dto: CreateUserDto): Promise<User> {
        const existing = await this.findByEmail(dto.email);
        if (existing) {
            throw new ConflictException(`User with email "${dto.email}" already exists`);
        }

        const saltRounds = 10;
        const passwordHash = await bcrypt.hash(dto.password, saltRounds);

        const user = this.userRepository.create({
            email: dto.email.toLowerCase().trim(),
            passwordHash,
            fullName: dto.fullName.trim(),
            role: dto.role,
            isActive: dto.isActive ?? true,
        });

        const savedUser = await this.userRepository.save(user);

        // Delete passwordHash before returning to prevent accidental leakage
        delete (savedUser as Partial<User>).passwordHash;
        return savedUser;
    }

    async update(id: string, dto: UpdateUserDto, currentUserId?: string): Promise<User> {
        const user = await this.findById(id);
        if (!user) {
            throw new NotFoundException(`User with ID "${id}" not found`);
        }

        if (dto.isActive === false) {
            if (currentUserId && id === currentUserId) {
                throw new BadRequestException('You cannot deactivate your own account');
            }
            if (user.role === UserRole.OWNER) {
                const activeOwners = await this.userRepository.count({
                    where: { role: UserRole.OWNER, isActive: true },
                });
                if (activeOwners <= 1) {
                    throw new BadRequestException('Cannot deactivate the last active OWNER');
                }
            }
        }

        if (dto.role && dto.role !== user.role && user.role === UserRole.OWNER) {
            const activeOwners = await this.userRepository.count({
                where: { role: UserRole.OWNER, isActive: true },
            });
            if (activeOwners <= 1) {
                throw new BadRequestException('Cannot change the role of the last active OWNER');
            }
        }

        if (dto.fullName !== undefined) {
            user.fullName = dto.fullName.trim();
        }

        if (dto.role !== undefined) {
            user.role = dto.role;
        }

        if (dto.isActive !== undefined) {
            user.isActive = dto.isActive;
        }

        const updated = await this.userRepository.save(user);
        delete (updated as Partial<User>).passwordHash;
        return updated;
    }

    async changePassword(id: string, newPassword: string): Promise<{ message: string }> {
        const user = await this.findById(id);
        if (!user) {
            throw new NotFoundException(`User with ID "${id}" not found`);
        }

        const saltRounds = 10;
        const passwordHash = await bcrypt.hash(newPassword, saltRounds);
        await this.userRepository.update(id, { passwordHash });

        return { message: 'Password updated successfully' };
    }

    async remove(id: string, currentUserId?: string): Promise<void> {
        const user = await this.findById(id);
        if (!user) {
            throw new NotFoundException(`User with ID "${id}" not found`);
        }

        if (currentUserId && id === currentUserId) {
            throw new BadRequestException('You cannot delete your own account');
        }

        if (user.role === UserRole.OWNER) {
            const ownerCount = await this.userRepository.count({
                where: { role: UserRole.OWNER },
            });
            if (ownerCount <= 1) {
                throw new BadRequestException('Cannot delete the last OWNER account');
            }
        }

        await this.userRepository.remove(user);
    }

    async count(): Promise<number> {
        return this.userRepository.count();
    }

    async seedInitialOwner(
        email = 'owner@clothingstore.com',
        password = 'OwnerPassword123!',
        fullName = 'Business Owner',
    ): Promise<User | null> {
        const existing = await this.findByEmail(email);
        if (existing) {
            return existing;
        }

        try {
            this.logger.log(`Seeding initial OWNER user (${email})...`);
            const owner = await this.create({
                email,
                password,
                fullName,
                role: UserRole.OWNER,
                isActive: true,
            });
            this.logger.log(`Initial OWNER created with ID: ${owner.id}`);
            return owner;
        } catch {
            return this.findByEmail(email);
        }
    }
}
