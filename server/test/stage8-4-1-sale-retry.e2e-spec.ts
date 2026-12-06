import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { UserRole, LocationType, InventoryItemStatus } from '../src/common/enums.js';
import { DataSource } from 'typeorm';
import { InventoryItem } from '../src/inventory/inventory-item.entity.js';
import { Sale } from '../src/sales/sale.entity.js';

describe('Stage 8.4.1: Sale Transaction, Concurrency & Retry Audit E2E Tests', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;
    let dataSource: DataSource;

    const ownerEmail = 'stage841.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;

    const salesEmail = 'stage841.sales@clothingstore.com';
    const salesPassword = 'SalesPassword123!';
    let salesToken: string;

    let storeLocationId: string;
    let godownLocationId: string;
    let categoryId: string;
    let productId: string;

    // Test items
    let normalItemId: string;
    let normalItemCode: string;

    let duplicateTestItemId: string;
    let duplicateTestItemCode: string;

    let networkDropItemId: string;
    let networkDropItemCode: string;

    let concurrentItemCode: string;

    let rollbackValidItemId: string;
    let rollbackValidItemCode: string;

    let godownItemCode: string;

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
        locationsService = app.get<LocationsService>(LocationsService);
        dataSource = app.get<DataSource>(DataSource);

        await locationsService.seedInitialLocations();

        // Setup users
        let owner = await usersService.findByEmail(ownerEmail);
        if (!owner) {
            owner = await usersService.create({
                email: ownerEmail,
                password: ownerPassword,
                fullName: 'Stage 8.4.1 Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        let sales = await usersService.findByEmail(salesEmail);
        if (!sales) {
            sales = await usersService.create({
                email: salesEmail,
                password: salesPassword,
                fullName: 'Stage 8.4.1 Salesperson',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        const ownerLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        ownerToken = ownerLoginRes.body.accessToken;

        const salesLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail, password: salesPassword });
        salesToken = salesLoginRes.body.accessToken;

        const locRes = await request(app.getHttpServer())
            .get('/api/locations')
            .set('Authorization', `Bearer ${ownerToken}`);
        const store = locRes.body.find((l: any) => l.type === LocationType.STORE);
        const godown = locRes.body.find((l: any) => l.type === LocationType.GODOWN);
        storeLocationId = store.id;
        godownLocationId = godown.id;

        // Create category and product
        const catRes = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ name: `Stage 841 Apparel ${Date.now()}` });
        categoryId = catRes.body.id;

        const prodRes = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku: `SKU-841-${Date.now()}`,
                name: 'Premium Silk Shirt',
                categoryId,
                size: 'M',
                color: 'Emerald',
                defaultSellingPrice: 1500.00,
            });
        productId = prodRes.body.id;

        // Receive 6 units into GODOWN
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: godownLocationId,
                quantity: 6,
                unitPurchaseCost: 650.00,
                unitSellingPrice: 1500.00,
            });

        const items = rcvRes.body.items;

        // Transfer 0 -> normal sale
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[0].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        normalItemId = items[0].id;
        normalItemCode = items[0].itemCode;

        // Transfer 1 -> duplicate check
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[1].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        duplicateTestItemId = items[1].id;
        duplicateTestItemCode = items[1].itemCode;

        // Transfer 2 -> network drop & retry test
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[2].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        networkDropItemId = items[2].id;
        networkDropItemCode = items[2].itemCode;

        // Transfer 3 -> concurrency test
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[3].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        concurrentItemCode = items[3].itemCode;

        // Transfer 4 -> multi-item rollback candidate
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[4].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        rollbackValidItemId = items[4].id;
        rollbackValidItemCode = items[4].itemCode;

        // Item 5 stays at GODOWN
        godownItemCode = items[5].itemCode;
    });

    afterAll(async () => {
        await app.close();
    });

    // Scenario 1: Normal sale succeeds
    it('Scenario 1: Normal sale succeeds with atomicity and marks item SOLD', async () => {
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Aarav Patel',
                customerPhone: '+91 98765 11111',
                items: [{ itemId: normalItemCode }],
            });

        expect(res.status).toBe(201);
        expect(res.body.saleNumber).toMatch(/^SALE-\d{4}-\d{6}$/);
        expect(res.body.totalAmount).toBe('1500.00');

        // Confirm inventory item is SOLD in DB
        const itemRepo = dataSource.getRepository(InventoryItem);
        const item = await itemRepo.findOne({ where: { id: normalItemId } });
        expect(item?.status).toBe(InventoryItemStatus.SOLD);
    });

    // Scenario 2: Duplicate item in same checkout payload is rejected
    it('Scenario 2: Duplicate item identifiers in the same request are rejected (400 Bad Request)', async () => {
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Duplicate Attempt Customer',
                customerPhone: '+91 98765 22222',
                items: [
                    { itemId: duplicateTestItemCode },
                    { itemId: duplicateTestItemCode },
                ],
            });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain('Duplicate items detected in sale request');

        // Verify item is still AVAILABLE in DB
        const itemRepo = dataSource.getRepository(InventoryItem);
        const item = await itemRepo.findOne({ where: { id: duplicateTestItemId } });
        expect(item?.status).toBe(InventoryItemStatus.AVAILABLE);
    });

    // Scenario 3 & 4: Network drop after server commit & client retry behavior
    it('Scenario 3 & 4: Network drop after commit and subsequent retry behavior (absence of request-level idempotency)', async () => {
        // Step A: Initial sale request succeeds on server and commits
        const initialPayload = {
            customerName: 'Network Drop Customer',
            customerPhone: '+91 98765 33333',
            items: [{ itemId: networkDropItemCode }],
        };

        const firstRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send(initialPayload);

        expect(firstRes.status).toBe(201);
        const committedSaleNumber = firstRes.body.saleNumber;
        expect(committedSaleNumber).toBeDefined();

        // Step B: Verify database state (Simulating scenario where response was committed, but network dropped before client received HTTP 201)
        const itemRepo = dataSource.getRepository(InventoryItem);
        const itemInDb = await itemRepo.findOne({ where: { id: networkDropItemId } });
        expect(itemInDb?.status).toBe(InventoryItemStatus.SOLD);

        const saleRepo = dataSource.getRepository(Sale);
        const saleInDb = await saleRepo.findOne({ where: { saleNumber: committedSaleNumber } });
        expect(saleInDb).toBeDefined();
        expect(saleInDb?.totalAmount).toBe('1500.00');

        // Step C: Client retries the exact same checkout payload after network reconnect
        const retryRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send(initialPayload);

        // Verification of system behavior:
        // Physical idempotency holds: The item CANNOT be double sold!
        expect(retryRes.status).toBe(400);
        expect(retryRes.body.message).toMatch(/(already been SOLD|already recorded in sale)/i);

        // Architectural finding:
        // Because request-level idempotency key is not implemented, the client receives 400 Bad Request
        // rather than the previously committed sale details.
    });

    // Scenario 5: Concurrent checkout attempts on the same physical item
    it('Scenario 5: Concurrent checkout attempts on the same physical item serialize via row locks (1 succeeds, 1 fails)', async () => {
        const [reqA, reqB] = await Promise.all([
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    customerName: 'Concurrent Buyer Alpha',
                    customerPhone: '+91 99000 00001',
                    items: [{ itemId: concurrentItemCode }],
                }),
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    customerName: 'Concurrent Buyer Beta',
                    customerPhone: '+91 99000 00002',
                    items: [{ itemId: concurrentItemCode }],
                }),
        ]);

        const statuses = [reqA.status, reqB.status];
        expect(statuses).toContain(201);
        expect(statuses).toContain(400);

        const successRes = reqA.status === 201 ? reqA : reqB;
        const failRes = reqA.status === 400 ? reqA : reqB;

        expect(successRes.body.saleNumber).toBeDefined();
        expect(failRes.body.message).toMatch(/(already been SOLD|already recorded in sale)/i);
    });

    // Scenario 6: Transactional rollback on multi-item failure leaves 0 partial records
    it('Scenario 6: Transactional rollback on multi-item failure leaves 0 partial records and candidate item remains AVAILABLE', async () => {
        // rollbackValidItemCode is at STORE (valid)
        // godownItemCode is at GODOWN (invalid for sale)
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Rollback Multi Buyer',
                customerPhone: '+91 84199 44444',
                items: [
                    { itemId: rollbackValidItemCode },
                    { itemId: godownItemCode },
                ],
            });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain('must be transferred to STORE before sale');

        // Confirm rollback: candidate item MUST still be AVAILABLE in DB
        const itemRepo = dataSource.getRepository(InventoryItem);
        const item = await itemRepo.findOne({ where: { id: rollbackValidItemId } });
        expect(item?.status).toBe(InventoryItemStatus.AVAILABLE);

        // Verify no sale was created for customer
        const saleRepo = dataSource.getRepository(Sale);
        const partialSale = await saleRepo.findOne({ where: { customerPhone: '+91 84199 44444' } });
        expect(partialSale).toBeNull();
    });
});
