import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

describe('AppController (e2e)', () => {
    let app: INestApplication;

    beforeAll(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.setGlobalPrefix('api');
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    it('/api (GET)', () => {
        return request(app.getHttpServer())
            .get('/api')
            .expect(200)
            .expect('Hello World!');
    });

    it('/api/health (GET)', async () => {
        const res = await request(app.getHttpServer())
            .get('/api/health')
            .expect(200);

        expect(res.body.status).toBe('ok');
        expect(res.body.database).toBeDefined();
        expect(res.body.database.status).toBe('up');
        expect(res.body.uptime).toBeTypeOf('number');
        expect(res.headers['x-correlation-id']).toBeDefined();
    });
});
