import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { UserRole } from '../src/common/enums.js';

describe('Auth & Security (e2e)', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let jwtService: JwtService;

    const testOwnerEmail = 'owner@clothingstore.com';
    const testOwnerPassword = 'OwnerPassword123!';

    const testSalesEmail = 'sales.e2e@clothingstore.com';
    const testSalesPassword = 'SalesPassword123!';

    let ownerToken: string;
    let salesToken: string;

    beforeAll(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.setGlobalPrefix('api');
        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                forbidNonWhitelisted: true,
                transform: true,
            }),
        );
        await app.init();

        usersService = app.get<UsersService>(UsersService);
        jwtService = app.get<JwtService>(JwtService);

        // Ensure owner exists
        await usersService.seedInitialOwner(testOwnerEmail, testOwnerPassword, 'Test Owner');

        // Ensure a sales person exists for testing
        const existingSales = await usersService.findByEmail(testSalesEmail);
        if (!existingSales) {
            await usersService.create({
                email: testSalesEmail,
                password: testSalesPassword,
                fullName: 'Test Salesperson',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }
    });

    afterAll(async () => {
        await app.close();
    });

    describe('POST /api/auth/login', () => {
        it('should return 400 when body fails validation', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/auth/login')
                .send({
                    email: 'not-an-email',
                    password: '',
                });

            expect(res.status).toBe(400);
        });

        it('should return 401 when password is wrong', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/auth/login')
                .send({
                    email: testOwnerEmail,
                    password: 'WrongPassword!',
                });

            expect(res.status).toBe(401);
            expect(res.body.message).toBe('Invalid email or password');
        });

        it('should return 401 when email does not exist', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/auth/login')
                .send({
                    email: 'ghost@clothingstore.com',
                    password: 'SomePassword123!',
                });

            expect(res.status).toBe(401);
            expect(res.body.message).toBe('Invalid email or password');
        });

        it('should successfully log in OWNER and return JWT + user profile', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/auth/login')
                .send({
                    email: testOwnerEmail,
                    password: testOwnerPassword,
                });

            expect(res.status).toBe(200);
            expect(res.body).toHaveProperty('accessToken');
            expect(res.body.user).toMatchObject({
                email: testOwnerEmail,
                role: UserRole.OWNER,
                isActive: true,
            });
            expect(res.body.user).not.toHaveProperty('passwordHash');

            ownerToken = res.body.accessToken;
        });

        it('should successfully log in SALES_PERSON and return JWT', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/auth/login')
                .send({
                    email: testSalesEmail,
                    password: testSalesPassword,
                });

            expect(res.status).toBe(200);
            expect(res.body.user.role).toBe(UserRole.SALES_PERSON);

            salesToken = res.body.accessToken;
        });
    });

    describe('GET /api/auth/me', () => {
        it('should return 401 when token is missing', async () => {
            const res = await request(app.getHttpServer()).get('/api/auth/me');
            expect(res.status).toBe(401);
        });

        it('should return 401 when token is invalid or corrupted', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/auth/me')
                .set('Authorization', 'Bearer invalid-token-xyz');

            expect(res.status).toBe(401);
        });

        it('should return 401 when JWT token is expired', async () => {
            const expiredToken = jwtService.sign(
                { sub: 'test-id', email: testOwnerEmail, role: UserRole.OWNER },
                { expiresIn: '-10s' },
            );

            const res = await request(app.getHttpServer())
                .get('/api/auth/me')
                .set('Authorization', `Bearer ${expiredToken}`);

            expect(res.status).toBe(401);
        });

        it('should return 200 with OWNER profile when valid token provided', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/auth/me')
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(res.status).toBe(200);
            expect(res.body.email).toBe(testOwnerEmail);
            expect(res.body.role).toBe(UserRole.OWNER);
            expect(res.body).not.toHaveProperty('passwordHash');
        });

        it('should return 200 with SALES_PERSON profile when valid token provided', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/auth/me')
                .set('Authorization', `Bearer ${salesToken}`);

            expect(res.status).toBe(200);
            expect(res.body.email).toBe(testSalesEmail);
            expect(res.body.role).toBe(UserRole.SALES_PERSON);
            expect(res.body).not.toHaveProperty('passwordHash');
        });
    });

    describe('Role-Based Authorization (RolesGuard)', () => {
        it('should reject unauthenticated request to protected admin endpoint with 401', async () => {
            const res = await request(app.getHttpServer()).get('/api/admin/ping');
            expect(res.status).toBe(401);
        });

        it('should forbid SALES_PERSON from accessing OWNER-only endpoint with 403', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/admin/ping')
                .set('Authorization', `Bearer ${salesToken}`);

            expect(res.status).toBe(403);
            expect(res.body.message).toContain('Access denied');
        });

        it('should allow OWNER to access OWNER-only endpoint with 200', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/admin/ping')
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                status: 'ok',
                roleRequired: UserRole.OWNER,
            });
        });
    });

    describe('Rate Limiting (ThrottlerGuard)', () => {
        it('should enforce rate limits on login endpoint after consecutive attempts', async () => {
            // AuthController.login has limit 5 per 60000ms
            const promises = Array.from({ length: 6 }).map(() =>
                request(app.getHttpServer())
                    .post('/api/auth/login')
                    .send({
                        email: 'rate.limit@test.com',
                        password: 'RandomPassword123!',
                    }),
            );

            const responses = await Promise.all(promises);
            const statuses = responses.map((r) => r.status);

            // At least one request should be 429 Too Many Requests
            expect(statuses).toContain(429);
        });
    });
});
