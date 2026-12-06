import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { UserRole } from '../common/enums.js';
import { User } from '../users/user.entity.js';

describe('AuthService', () => {
    let authService: AuthService;
    let usersService: Partial<UsersService>;
    let jwtService: Partial<JwtService>;

    const mockPassword = 'CorrectPassword123!';
    let mockPasswordHash: string;

    const mockUser: User = {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'owner@clothingstore.com',
        fullName: 'Business Owner',
        role: UserRole.OWNER,
        isActive: true,
        passwordHash: '',
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    beforeEach(async () => {
        mockPasswordHash = await bcrypt.hash(mockPassword, 10);
        mockUser.passwordHash = mockPasswordHash;

        usersService = {
            findByEmail: vi.fn(),
            findById: vi.fn(),
        };

        jwtService = {
            sign: vi.fn().mockReturnValue('mock.jwt.token'),
        };

        authService = new AuthService(
            usersService as UsersService,
            jwtService as JwtService,
        );
    });

    describe('login', () => {
        it('should successfully authenticate with valid credentials and return accessToken', async () => {
            (usersService.findByEmail as any).mockResolvedValue({ ...mockUser });

            const result = await authService.login({
                email: 'owner@clothingstore.com',
                password: mockPassword,
            });

            expect(result).toHaveProperty('accessToken', 'mock.jwt.token');
            expect(result.user).toEqual({
                id: mockUser.id,
                email: mockUser.email,
                fullName: mockUser.fullName,
                role: mockUser.role,
                isActive: true,
                createdAt: mockUser.createdAt,
                updatedAt: mockUser.updatedAt,
            });
            expect(result.user).not.toHaveProperty('passwordHash');
            expect(jwtService.sign).toHaveBeenCalledWith({
                sub: mockUser.id,
                email: mockUser.email,
                role: mockUser.role,
            });
        });

        it('should throw UnauthorizedException when email does not exist', async () => {
            (usersService.findByEmail as any).mockResolvedValue(null);

            await expect(
                authService.login({
                    email: 'nonexistent@example.com',
                    password: 'anyPassword',
                }),
            ).rejects.toThrow(UnauthorizedException);
        });

        it('should throw UnauthorizedException when password is incorrect', async () => {
            (usersService.findByEmail as any).mockResolvedValue({ ...mockUser });

            await expect(
                authService.login({
                    email: mockUser.email,
                    password: 'WrongPassword!',
                }),
            ).rejects.toThrow(UnauthorizedException);
        });

        it('should throw UnauthorizedException when user account is deactivated', async () => {
            (usersService.findByEmail as any).mockResolvedValue({
                ...mockUser,
                isActive: false,
            });

            await expect(
                authService.login({
                    email: mockUser.email,
                    password: mockPassword,
                }),
            ).rejects.toThrow(UnauthorizedException);
        });
    });
});
