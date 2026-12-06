import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { UserRole } from '../src/common/enums.js';

describe('Stage 8 — Production Hardening, Security & Reliability (e2e)', () => {
  let app: INestApplication;
  let usersService: UsersService;
  let jwtService: JwtService;

  const testOwnerEmail = 'owner.stage8@clothingstore.com';
  const testOwnerPassword = 'Stage8OwnerPass123!';

  const testSalesEmail = 'sales.stage8@clothingstore.com';
  const testSalesPassword = 'Stage8SalesPass123!';

  const deactivatedEmail = 'deactivated.stage8@clothingstore.com';
  const deactivatedPassword = 'DeactivatedPass123!';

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
    let owner = await usersService.findByEmail(testOwnerEmail);
    if (!owner) {
      owner = await usersService.create({
        email: testOwnerEmail,
        password: testOwnerPassword,
        fullName: 'Stage8 Owner',
        role: UserRole.OWNER,
        isActive: true,
      });
    }

    // Ensure sales person exists
    let sales = await usersService.findByEmail(testSalesEmail);
    if (!sales) {
      sales = await usersService.create({
        email: testSalesEmail,
        password: testSalesPassword,
        fullName: 'Stage8 Salesperson',
        role: UserRole.SALES_PERSON,
        isActive: true,
      });
    }

    // Ensure deactivated user exists
    let deactivated = await usersService.findByEmail(deactivatedEmail);
    if (!deactivated) {
      deactivated = await usersService.create({
        email: deactivatedEmail,
        password: deactivatedPassword,
        fullName: 'Stage8 Deactivated',
        role: UserRole.SALES_PERSON,
        isActive: false,
      });
    }

    // Login owner
    const ownerRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: testOwnerEmail, password: testOwnerPassword });
    ownerToken = ownerRes.body.accessToken;

    // Login salesperson
    const salesRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: testSalesEmail, password: testSalesPassword });
    salesToken = salesRes.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('1. Health Probe & Monitoring Endpoint', () => {
    it('GET /api/health returns 200 with database status up', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);

      expect(res.body.status).toBe('ok');
      expect(res.body.database).toBeDefined();
      expect(res.body.database.status).toBe('up');
      expect(res.body.database.responseTimeMs).toBeTypeOf('number');
      expect(res.body.uptime).toBeTypeOf('number');
      expect(res.body.timestamp).toBeDefined();
    });

    it('GET /api/health is accessible publicly without JWT', async () => {
      await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);
    });
  });

  describe('2. Correlation ID Middleware & Request Tracing', () => {
    it('generates an X-Correlation-Id header when none is provided', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);

      expect(res.headers['x-correlation-id']).toBeDefined();
      expect(typeof res.headers['x-correlation-id']).toBe('string');
      expect(res.headers['x-correlation-id'].length).toBeGreaterThan(10);
    });

    it('preserves and echoes back client-supplied X-Correlation-Id', async () => {
      const customId = 'client-trace-hardening-9988';
      const res = await request(app.getHttpServer())
        .get('/api/health')
        .set('X-Correlation-Id', customId)
        .expect(200);

      expect(res.headers['x-correlation-id']).toBe(customId);
    });
  });

  describe('3. Global Exception Filter & Error Contract Standardization', () => {
    it('includes correlationId, path, timestamp and status on 400 validation error', async () => {
      const customId = 'err-trace-validation-001';
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('X-Correlation-Id', customId)
        .send({ email: 'not-an-email', password: '' })
        .expect(400);

      expect(res.headers['x-correlation-id']).toBe(customId);
      expect(res.body.statusCode).toBe(400);
      expect(res.body.path).toBe('/api/auth/login');
      expect(res.body.correlationId).toBe(customId);
      expect(res.body.timestamp).toBeDefined();
      expect(Array.isArray(res.body.message)).toBe(true);
    });

    it('includes correlationId, path, timestamp on 401 unauthorized', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users')
        .expect(401);

      expect(res.body.statusCode).toBe(401);
      expect(res.body.path).toBe('/api/users');
      expect(res.body.correlationId).toBeDefined();
      expect(res.body.timestamp).toBeDefined();
    });

    it('includes correlationId, path, timestamp on 403 forbidden', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users')
        .set('Authorization', `Bearer ${salesToken}`)
        .expect(403);

      expect(res.body.statusCode).toBe(403);
      expect(res.body.path).toBe('/api/users');
      expect(res.body.correlationId).toBeDefined();
      expect(res.body.timestamp).toBeDefined();
    });

    it('rejects unknown fields via forbidNonWhitelisted with standard 400 structure', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: testOwnerEmail,
          password: testOwnerPassword,
          unknownMaliciousField: 'exploit',
        })
        .expect(400);

      expect(res.body.statusCode).toBe(400);
      expect(res.body.correlationId).toBeDefined();
    });
  });

  describe('4. Authentication & Security Edge Cases', () => {
    it('rejects expired JWT token with 401', async () => {
      // Craft an expired token (expiresIn -10s)
      const expiredToken = jwtService.sign(
        {
          sub: '00000000-0000-0000-0000-000000000000',
          email: 'expired@store.com',
          role: UserRole.OWNER,
        },
        { expiresIn: '-10s' },
      );

      const res = await request(app.getHttpServer())
        .get('/api/users')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect(401);

      expect(res.body.statusCode).toBe(401);
    });

    it('rejects forged JWT with invalid signature with 401', async () => {
      const forgedToken = jwtService.sign(
        {
          sub: '00000000-0000-0000-0000-000000000000',
          email: 'forged@store.com',
          role: UserRole.OWNER,
        },
        { secret: 'wrong-secret-key-12345' },
      );

      const res = await request(app.getHttpServer())
        .get('/api/users')
        .set('Authorization', `Bearer ${forgedToken}`)
        .expect(401);

      expect(res.body.statusCode).toBe(401);
    });

    it('rejects login attempt from deactivated user with 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: deactivatedEmail,
          password: deactivatedPassword,
        })
        .expect(401);

      expect(res.body.message).toContain('deactivated');
    });
  });

  describe('5. RBAC Strict Boundaries & Endpoint Protection', () => {
    it('blocks SALES_PERSON from GET /api/users with 403', async () => {
      await request(app.getHttpServer())
        .get('/api/users')
        .set('Authorization', `Bearer ${salesToken}`)
        .expect(403);
    });

    it('allows OWNER to access GET /api/users with 200', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
    });

    it('blocks SALES_PERSON from POST /api/users with 403', async () => {
      await request(app.getHttpServer())
        .post('/api/users')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({
          email: 'unauthorized-user@store.com',
          password: 'Password123!',
          fullName: 'Unauthorized',
          role: UserRole.SALES_PERSON,
        })
        .expect(403);
    });

    it('blocks SALES_PERSON from GET /api/analytics/overview with 403', async () => {
      await request(app.getHttpServer())
        .get('/api/analytics/overview?range=TODAY')
        .set('Authorization', `Bearer ${salesToken}`)
        .expect(403);
    });

    it('allows OWNER to access GET /api/analytics/overview with 200', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/analytics/overview?range=TODAY')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(res.body.dateRange.preset).toBe('TODAY');
      expect(res.body.summary).toBeDefined();
    });

    it('blocks SALES_PERSON from GET /api/inventory/transfers with 403', async () => {
      await request(app.getHttpServer())
        .get('/api/inventory/transfers')
        .set('Authorization', `Bearer ${salesToken}`)
        .expect(403);
    });

    it('allows OWNER to access GET /api/inventory/transfers with 200', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/inventory/transfers')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);

      expect(Array.isArray(res.body.transfers)).toBe(true);
      expect(typeof res.body.total).toBe('number');
    });
  });

  describe('6. Connection Pool Resilience Under Concurrency', () => {
    it('handles 25 concurrent /api/health queries cleanly without pool starvation', async () => {
      const requests = Array.from({ length: 25 }, (_, i) =>
        request(app.getHttpServer())
          .get('/api/health')
          .set('X-Correlation-Id', `concurrency-probe-${i}`)
          .expect(200),
      );

      const responses = await Promise.all(requests);
      expect(responses.length).toBe(25);
      responses.forEach((res, i) => {
        expect(res.body.status).toBe('ok');
        expect(res.body.database.status).toBe('up');
        expect(res.headers['x-correlation-id']).toBe(`concurrency-probe-${i}`);
      });
    });
  });
});
