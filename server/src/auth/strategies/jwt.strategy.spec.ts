import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy.js';
import { UsersService } from '../../users/users.service.js';
import { UserRole } from '../../common/enums.js';
import { User } from '../../users/user.entity.js';

describe('JwtStrategy', () => {
    let strategy: JwtStrategy;
    let configService: Partial<ConfigService>;
    let usersService: Partial<UsersService>;

    const mockUser: User = {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'owner@clothingstore.com',
        fullName: 'Business Owner',
        role: UserRole.OWNER,
        isActive: true,
        passwordHash: 'hash',
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    beforeEach(() => {
        configService = {
            get: vi.fn().mockReturnValue('test-secret-at-least-32-chars-long'),
        };

        usersService = {
            findById: vi.fn(),
        };

        strategy = new JwtStrategy(
            configService as ConfigService,
            usersService as UsersService,
        );
    });

    it('should validate and return active user from valid payload', async () => {
        (usersService.findById as any).mockResolvedValue(mockUser);

        const result = await strategy.validate({
            sub: mockUser.id,
            email: mockUser.email,
            role: mockUser.role,
        });

        expect(result).toEqual(mockUser);
    });

    it('should throw UnauthorizedException when user not found in database', async () => {
        (usersService.findById as any).mockResolvedValue(null);

        await expect(
            strategy.validate({
                sub: 'nonexistent-id',
                email: 'test@example.com',
                role: UserRole.SALES_PERSON,
            }),
        ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException when user is deactivated', async () => {
        (usersService.findById as any).mockResolvedValue({
            ...mockUser,
            isActive: false,
        });

        await expect(
            strategy.validate({
                sub: mockUser.id,
                email: mockUser.email,
                role: mockUser.role,
            }),
        ).rejects.toThrow(UnauthorizedException);
    });
});
