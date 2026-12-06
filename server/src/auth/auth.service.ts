import {
    Injectable,
    UnauthorizedException,
    Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtPayload } from './interfaces/jwt-payload.interface.js';
import { LoginResponseDto } from './dto/auth-response.dto.js';
import { User } from '../users/user.entity.js';

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(
        private readonly usersService: UsersService,
        private readonly jwtService: JwtService,
    ) {}

    async validateUserCredentials(dto: LoginDto): Promise<User> {
        const user = await this.usersService.findByEmail(dto.email, true);

        if (!user) {
            this.logger.warn(`Failed login attempt: non-existent email "${dto.email}"`);
            throw new UnauthorizedException('Invalid email or password');
        }

        if (!user.isActive) {
            this.logger.warn(`Login rejected: deactivated user account "${dto.email}"`);
            throw new UnauthorizedException('User account has been deactivated');
        }

        const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);

        if (!isPasswordValid) {
            this.logger.warn(`Failed login attempt: invalid password for "${dto.email}"`);
            throw new UnauthorizedException('Invalid email or password');
        }

        return user;
    }

    async login(dto: LoginDto): Promise<LoginResponseDto> {
        const user = await this.validateUserCredentials(dto);

        const payload: JwtPayload = {
            sub: user.id,
            email: user.email,
            role: user.role,
        };

        const accessToken = this.jwtService.sign(payload);

        // Sanitize user before response
        delete (user as Partial<User>).passwordHash;

        return {
            accessToken,
            user: {
                id: user.id,
                email: user.email,
                fullName: user.fullName,
                role: user.role,
                isActive: user.isActive,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
            },
        };
    }
}
