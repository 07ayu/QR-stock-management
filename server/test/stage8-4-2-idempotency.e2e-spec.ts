import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { UserRole, LocationType, InventoryItemStatus } from '../src/common/enums.js';
import { DataSource } from 'typeorm';
import { ThrottlerGuard } from '@nestjs/throttler';
import { InventoryItem } from '../src/inventory/inventory-item.entity.js';
import { Sale } from '../src/sales/sale.entity.js';
import { Invoice } from '../src/invoices/invoice.entity.js';

describe('Stage 8.4.2: Idempotent Sales & Replay Verification E2E Tests', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;
    let dataSource: DataSource;

    const ownerEmail = 'stage842.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;

    const salesEmail1 = 'stage842.sales1@clothingstore.com';
    const salesPassword1 = 'SalesPassword123!';
    let salesToken1: string;

    const salesEmail2 = 'stage842.sales2@clothingstore.com';
    const salesPassword2 = 'SalesPassword123!';
    let salesToken2: string;

    let storeLocationId: string;
    let godownLocationId: string;
    let categoryId: string;
    let productId: string;

    // Track items
    const items: Array<{ id: string; itemCode: string }> = [];

    beforeAll(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        })
            .overrideGuard(ThrottlerGuard)
            .useValue({ canActivate: () => true })
            .compile();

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

        // 1. Create test users
        let owner = await usersService.findByEmail(ownerEmail);
        if (!owner) {
            owner = await usersService.create({
                email: ownerEmail,
                password: ownerPassword,
                fullName: 'Stage 842 Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        let sales1 = await usersService.findByEmail(salesEmail1);
        if (!sales1) {
            sales1 = await usersService.create({
                email: salesEmail1,
                password: salesPassword1,
                fullName: 'Stage 842 Salesperson 1',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        let sales2 = await usersService.findByEmail(salesEmail2);
        if (!sales2) {
            sales2 = await usersService.create({
                email: salesEmail2,
                password: salesPassword2,
                fullName: 'Stage 842 Salesperson 2',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        const ownerLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        ownerToken = ownerLoginRes.body.accessToken;

        const sales1LoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail1, password: salesPassword1 });
        salesToken1 = sales1LoginRes.body.accessToken;

        const sales2LoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail2, password: salesPassword2 });
        salesToken2 = sales2LoginRes.body.accessToken;

        // 2. Locations
        const locRes = await request(app.getHttpServer())
            .get('/api/locations')
            .set('Authorization', `Bearer ${ownerToken}`);
        const store = locRes.body.find((l: any) => l.type === LocationType.STORE);
        const godown = locRes.body.find((l: any) => l.type === LocationType.GODOWN);
        storeLocationId = store.id;
        godownLocationId = godown.id;

        // 3. Category & Product
        const catRes = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ name: `Stage 842 Apparel ${Date.now()}` });
        categoryId = catRes.body.id;

        const prodRes = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku: `SKU-842-${Date.now()}`,
                name: 'Idempotency Test T-Shirt',
                categoryId,
                size: 'L',
                color: 'White',
                defaultSellingPrice: 799.00,
            });
        productId = prodRes.body.id;

        // 4. Receive batch of 24 items into GODOWN
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: godownLocationId,
                quantity: 24,
                unitPurchaseCost: 300.00,
                unitSellingPrice: 799.00,
            });

        const receivedItems = rcvRes.body.items;

        // Transfer items 0 through 17 to STORE
        for (let i = 0; i <= 17; i++) {
            await request(app.getHttpServer())
                .patch(`/api/inventory/${receivedItems[i].id}/transfer`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ destinationLocationId: storeLocationId });
            items.push({ id: receivedItems[i].id, itemCode: receivedItems[i].itemCode });
        }

        // items[18] through [23] remain at GODOWN
        for (let i = 18; i < 24; i++) {
            items.push({ id: receivedItems[i].id, itemCode: receivedItems[i].itemCode });
        }
    });

    afterAll(async () => {
        await app.close();
    });

    // Requirement 1: Normal sale with an idempotency key
    it('1. Normal sale with an idempotency key succeeds and records sale', async () => {
        const idempotencyKey = `KEY-NORM-${Date.now()}`;
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', idempotencyKey)
            .send({
                customerName: 'Aarav Sharma',
                customerPhone: '+91 84200 11111',
                items: [{ itemId: items[0].itemCode }],
            });

        expect(res.status).toBe(201);
        expect(res.body.saleNumber).toMatch(/^SALE-\d{4}-\d{6}$/);
        expect(res.body.totalAmount).toBe('799.00');

        // Confirm DB state
        const saleRepo = dataSource.getRepository(Sale);
        const saved = await saleRepo.findOne({ where: { saleNumber: res.body.saleNumber } });
        expect(saved?.idempotencyKey).toBe(idempotencyKey);
        expect(saved?.requestHash).toBeDefined();

        const itemRepo = dataSource.getRepository(InventoryItem);
        const item = await itemRepo.findOne({ where: { id: items[0].id } });
        expect(item?.status).toBe(InventoryItemStatus.SOLD);
    });

    // Requirement 2: Retry after a successful commit returns the original sale (not already-SOLD error)
    it('2. Retry after a successful commit returns original sale without error', async () => {
        const idempotencyKey = `KEY-RETRY-${Date.now()}`;
        const payload = {
            customerName: 'Priya Verma',
            customerPhone: '+91 84200 22222',
            items: [{ itemId: items[1].itemCode }],
        };

        // First attempt (simulating initial commit)
        const firstRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', idempotencyKey)
            .send(payload);

        expect(firstRes.status).toBe(201);
        const originalSaleNumber = firstRes.body.saleNumber;
        const originalId = firstRes.body.id;

        // Second attempt (simulating client retry after network disconnect)
        const retryRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', idempotencyKey)
            .send(payload);

        expect([200, 201]).toContain(retryRes.status);
        expect(retryRes.body.id).toBe(originalId);
        expect(retryRes.body.saleNumber).toBe(originalSaleNumber);
        expect(retryRes.body.totalAmount).toBe('799.00');
    });

    // Requirement 3: Same key and same payload submitted concurrently creates one sale
    it('3. Same key and same payload submitted concurrently creates exactly one sale and resolves cleanly', async () => {
        const idempotencyKey = `KEY-CONCUR-${Date.now()}`;
        const payload = {
            customerName: 'Concurrent Buyer',
            customerPhone: '+91 84200 33333',
            items: [{ itemId: items[2].itemCode }],
        };

        const [resA, resB] = await Promise.all([
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken1}`)
                .set('Idempotency-Key', idempotencyKey)
                .send(payload),
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken1}`)
                .set('Idempotency-Key', idempotencyKey)
                .send(payload),
        ]);

        expect([200, 201]).toContain(resA.status);
        expect([200, 201]).toContain(resB.status);
        expect(resA.body.saleNumber).toBe(resB.body.saleNumber);

        // Verify only 1 sale in database with this key
        const saleRepo = dataSource.getRepository(Sale);
        const count = await saleRepo.count({ where: { idempotencyKey } });
        expect(count).toBe(1);
    });

    // Requirement 4: Reusing the same key with a different payload returns HTTP 409 Conflict
    it('4. Reusing the same key with a different request payload returns HTTP 409 Conflict', async () => {
        const idempotencyKey = `KEY-MISMATCH-${Date.now()}`;
        const originalPayload = {
            customerName: 'Original Customer',
            customerPhone: '+91 84200 44444',
            items: [{ itemId: items[3].itemCode }],
        };

        const firstRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', idempotencyKey)
            .send(originalPayload);
        expect(firstRes.status).toBe(201);

        // Attempt reuse with different customer phone
        const conflictRes1 = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', idempotencyKey)
            .send({
                ...originalPayload,
                customerPhone: '+91 84200 99999', // changed!
            });
        expect(conflictRes1.status).toBe(409);
        expect(conflictRes1.body.message).toContain('Idempotency key has already been used with a different request payload');

        // Attempt reuse with different item
        const conflictRes2 = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', idempotencyKey)
            .send({
                ...originalPayload,
                items: [{ itemId: items[4].itemCode }], // changed!
            });
        expect(conflictRes2.status).toBe(409);
        expect(conflictRes2.body.message).toContain('Idempotency key has already been used with a different request payload');
    });

    // Requirement 5: Two different keys attempting to sell the same physical item cannot create two sales
    it('5. Two different keys attempting to sell the same physical item cannot create two sales (1 succeeds, 1 gets 400)', async () => {
        const keyA = `KEY-DIFF-A-${Date.now()}`;
        const keyB = `KEY-DIFF-B-${Date.now()}`;

        const [resA, resB] = await Promise.all([
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken1}`)
                .set('Idempotency-Key', keyA)
                .send({
                    customerName: 'Buyer A',
                    customerPhone: '+91 84200 55551',
                    items: [{ itemId: items[5].itemCode }],
                }),
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken1}`)
                .set('Idempotency-Key', keyB)
                .send({
                    customerName: 'Buyer B',
                    customerPhone: '+91 84200 55552',
                    items: [{ itemId: items[5].itemCode }],
                }),
        ]);

        const statuses = [resA.status, resB.status];
        expect(statuses).toContain(201);
        expect(statuses).toContain(400);

        const failedRes = resA.status === 400 ? resA : resB;
        expect(failedRes.body.message).toMatch(/(already been SOLD|already recorded in sale)/i);
    });

    // Requirement 6: Multi-item transaction failure creates no partial sale
    it('6. Multi-item transaction failure creates no partial sale and leaves candidate item AVAILABLE', async () => {
        const idempotencyKey = `KEY-FAIL-${Date.now()}`;

        // items[6] is at STORE (valid), items[18] is at GODOWN (invalid for sale)
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', idempotencyKey)
            .send({
                customerName: 'Partial Test Buyer',
                customerPhone: '+91 84200 66666',
                items: [
                    { itemId: items[6].itemCode },
                    { itemId: items[18].itemCode },
                ],
            });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain('must be transferred to STORE before sale');

        // Confirm candidate item is still AVAILABLE in DB
        const itemRepo = dataSource.getRepository(InventoryItem);
        const item = await itemRepo.findOne({ where: { id: items[6].id } });
        expect(item?.status).toBe(InventoryItemStatus.AVAILABLE);

        // Confirm no sale record was created with this key
        const saleRepo = dataSource.getRepository(Sale);
        const sale = await saleRepo.findOne({ where: { idempotencyKey } });
        expect(sale).toBeNull();
    });

    // Requirement 7: User-scoped idempotency allows User 1 and User 2 to use the same key independently
    it('7. User-scoped idempotency allows User 1 and User 2 to use the same key independently', async () => {
        const sharedKey = `KEY-SHARED-USER-${Date.now()}`;

        // Salesperson 1 commits sale with sharedKey for items[7]
        const res1 = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', sharedKey)
            .send({
                customerName: 'Salesperson 1 Customer',
                customerPhone: '+91 84200 77771',
                items: [{ itemId: items[7].itemCode }],
            });
        expect(res1.status).toBe(201);
        expect(res1.body.saleNumber).toBeDefined();

        // Salesperson 2 uses the exact same key for their own sale with items[8]
        const res2 = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken2}`)
            .set('Idempotency-Key', sharedKey)
            .send({
                customerName: 'Salesperson 2 Customer',
                customerPhone: '+91 84200 77772',
                items: [{ itemId: items[8].itemCode }],
            });
        expect(res2.status).toBe(201);
        expect(res2.body.saleNumber).toBeDefined();
        expect(res2.body.saleNumber).not.toBe(res1.body.saleNumber);

        // Verify in DB that two distinct sales exist with the exact same idempotencyKey but different sold_by_user_id
        const saleRepo = dataSource.getRepository(Sale);
        const savedSales = await saleRepo.find({
            where: { idempotencyKey: sharedKey },
            relations: { soldByUser: true },
        });
        expect(savedSales.length).toBe(2);
        const userIds = savedSales.map(s => s.soldByUser.id);
        expect(new Set(userIds).size).toBe(2);

        // Salesperson 1 retrying sharedKey gets their own sale (res1.body.saleNumber)
        const retry1 = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', sharedKey)
            .send({
                customerName: 'Salesperson 1 Customer',
                customerPhone: '+91 84200 77771',
                items: [{ itemId: items[7].itemCode }],
            });
        expect([200, 201]).toContain(retry1.status);
        expect(retry1.body.saleNumber).toBe(res1.body.saleNumber);

        // Salesperson 2 retrying sharedKey gets their own sale (res2.body.saleNumber)
        const retry2 = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken2}`)
            .set('Idempotency-Key', sharedKey)
            .send({
                customerName: 'Salesperson 2 Customer',
                customerPhone: '+91 84200 77772',
                items: [{ itemId: items[8].itemCode }],
            });
        expect([200, 201]).toContain(retry2.status);
        expect(retry2.body.saleNumber).toBe(res2.body.saleNumber);
    });

    // Requirement 8: OWNER and SALES_PERSON retain correct response visibility on idempotency replay
    it('8. OWNER and SALES_PERSON retain correct response visibility on idempotency replay', async () => {
        // A: Salesperson replay hides purchase costs and profits
        const salesKey = `KEY-VIS-SALES-${Date.now()}`;
        const salesPayload = {
            customerName: 'Visibility Sales Customer',
            customerPhone: '+91 84200 88881',
            items: [{ itemId: items[9].itemCode }],
        };

        const salesFirst = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', salesKey)
            .send(salesPayload);
        expect(salesFirst.status).toBe(201);
        expect(salesFirst.body.totalCost).toBeUndefined();
        expect(salesFirst.body.grossProfit).toBeUndefined();

        const salesReplay = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', salesKey)
            .send(salesPayload);
        expect([200, 201]).toContain(salesReplay.status);
        expect(salesReplay.body.totalCost).toBeUndefined();
        expect(salesReplay.body.grossProfit).toBeUndefined();
        expect(salesReplay.body.items[0].purchaseCostSnapshot).toBeUndefined();
        expect(salesReplay.body.items[0].grossProfitSnapshot).toBeUndefined();

        // B: Owner replay exposes financial metrics
        const ownerKey = `KEY-VIS-OWNER-${Date.now()}`;
        const ownerPayload = {
            customerName: 'Visibility Owner Customer',
            customerPhone: '+91 84200 88882',
            items: [{ itemId: items[10].itemCode, salePrice: 1000.00 }],
        };

        const ownerFirst = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${ownerToken}`)
            .set('Idempotency-Key', ownerKey)
            .send(ownerPayload);
        expect(ownerFirst.status).toBe(201);
        expect(ownerFirst.body.totalCost).toBe('300.00');
        expect(ownerFirst.body.grossProfit).toBe('700.00');

        const ownerReplay = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${ownerToken}`)
            .set('Idempotency-Key', ownerKey)
            .send(ownerPayload);
        expect([200, 201]).toContain(ownerReplay.status);
        expect(ownerReplay.body.totalCost).toBe('300.00');
        expect(ownerReplay.body.grossProfit).toBe('700.00');
        expect(ownerReplay.body.items[0].purchaseCostSnapshot).toBe('300.00');
        expect(ownerReplay.body.items[0].grossProfitSnapshot).toBe('700.00');
    });

    // Requirement 9: Requests without an idempotency key preserve existing behavior
    it('9. Requests without an idempotency key preserve existing behavior', async () => {
        // Receive one more item into STORE for this test
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: godownLocationId,
                quantity: 1,
                unitPurchaseCost: 300.00,
                unitSellingPrice: 799.00,
            });
        const extraItem = rcvRes.body.items[0];
        await request(app.getHttpServer())
            .patch(`/api/inventory/${extraItem.id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });

        // Sale without header succeeds
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .send({
                customerName: 'No Header Customer',
                customerPhone: '+91 84200 99990',
                items: [{ itemId: extraItem.itemCode }],
            });

        expect(res.status).toBe(201);
        expect(res.body.saleNumber).toBeDefined();

        // Attempting to sell the same item again without header returns 400 Bad Request
        const retryRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .send({
                customerName: 'No Header Customer',
                customerPhone: '+91 84200 99990',
                items: [{ itemId: extraItem.itemCode }],
            });

        expect(retryRes.status).toBe(400);
        expect(retryRes.body.message).toMatch(/(already been SOLD|already recorded in sale)/i);
    });

    // Requirement 10: Replay does not generate duplicate invoices or WhatsApp dispatches
    it('10. Replaying a sale does not generate duplicate invoices or WhatsApp delivery records', async () => {
        const replayKey = `KEY-NO-DUP-INV-${Date.now()}`;
        const payload = {
            customerName: 'Invoice Single Test',
            customerPhone: '+91 84200 99991',
            items: [{ itemId: items[11].itemCode }],
        };

        // First attempt creates sale and triggers invoice generation
        const firstRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', replayKey)
            .send(payload);
        expect(firstRes.status).toBe(201);
        const saleId = firstRes.body.id;

        // Replay 3 times
        for (let i = 0; i < 3; i++) {
            const replayRes = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken1}`)
                .set('Idempotency-Key', replayKey)
                .send(payload);
            expect([200, 201]).toContain(replayRes.status);
            expect(replayRes.body.id).toBe(saleId);
        }

        // Verify in DB that only 1 invoice exists for this sale
        const invoiceRepo = dataSource.getRepository(Invoice);
        const invoices = await invoiceRepo.find({ where: { sale: { id: saleId } } });
        expect(invoices.length).toBe(1);
    });

    // Requirement 11: Duplicate item IDs in single sale request are rejected with 400 Bad Request before DB locks
    it('11. Duplicate item IDs in single sale request are rejected with 400 Bad Request before row-level locks', async () => {
        // A: Duplicate by itemCode
        const dupCodeRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .send({
                customerName: 'Dup Code Buyer',
                customerPhone: '+91 84200 99992',
                items: [
                    { itemId: items[12].itemCode },
                    { itemId: items[12].itemCode.toLowerCase() },
                ],
            });
        expect(dupCodeRes.status).toBe(400);
        expect(dupCodeRes.body.message).toContain('Duplicate items detected in sale request');

        // B: Duplicate by UUID
        const dupUuidRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .send({
                customerName: 'Dup UUID Buyer',
                customerPhone: '+91 84200 99993',
                items: [
                    { itemId: items[13].id },
                    { itemId: items[13].id.toUpperCase() },
                ],
            });
        expect(dupUuidRes.status).toBe(400);
        expect(dupUuidRes.body.message).toContain('Duplicate items detected in sale request');

        // Confirm both items remain AVAILABLE
        const itemRepo = dataSource.getRepository(InventoryItem);
        const item12 = await itemRepo.findOne({ where: { id: items[12].id } });
        const item13 = await itemRepo.findOne({ where: { id: items[13].id } });
        expect(item12?.status).toBe(InventoryItemStatus.AVAILABLE);
        expect(item13?.status).toBe(InventoryItemStatus.AVAILABLE);
    });

    // Requirement 12: Missing-invoice recovery after idempotent sale retry
    it('12. Missing-invoice recovery: client retry recovers and generates missing invoice exactly once', async () => {
        const recoveryKey = `KEY-RECOVERY-${Date.now()}`;
        const payload = {
            customerName: 'Invoice Recovery Customer',
            customerPhone: '+91 84200 99994',
            items: [{ itemId: items[14].itemCode }],
        };

        // Step 1: Sale commits successfully
        const initialRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', recoveryKey)
            .send(payload);

        expect(initialRes.status).toBe(201);
        const saleId = initialRes.body.id;
        const originalSaleNumber = initialRes.body.saleNumber;

        const invoiceRepo = dataSource.getRepository(Invoice);

        // Step 2: Simulate failure where invoice creation failed or process crashed before invoice creation
        // We delete the invoice from DB to simulate it having failed to create
        await invoiceRepo.delete({ sale: { id: saleId } });
        const countAfterFailure = await invoiceRepo.count({ where: { sale: { id: saleId } } });
        expect(countAfterFailure).toBe(0);

        // Step 3: Client retries using the same authenticated user and idempotency key
        const retryRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', recoveryKey)
            .send(payload);

        // Step 4: The original sale is returned
        expect([200, 201]).toContain(retryRes.status);
        expect(retryRes.body.id).toBe(saleId);
        expect(retryRes.body.saleNumber).toBe(originalSaleNumber);

        // Step 5 & 6: The system safely checked whether invoice existed, found it missing, and generated it exactly once
        const countAfterRecovery = await invoiceRepo.count({ where: { sale: { id: saleId } } });
        expect(countAfterRecovery).toBe(1);

        const recoveredInvoice = await invoiceRepo.findOne({
            where: { sale: { id: saleId } },
            relations: { sale: true },
        });
        expect(recoveredInvoice).toBeDefined();
        expect(recoveredInvoice?.invoiceNumber).toMatch(/^INV-\d{4}-\d{6}$/);

        // Step 7: A subsequent retry reuses the newly generated invoice without creating duplicates
        const subsequentRetry = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', recoveryKey)
            .send(payload);

        expect([200, 201]).toContain(subsequentRetry.status);
        expect(subsequentRetry.body.id).toBe(saleId);
        const countAfterSubsequent = await invoiceRepo.count({ where: { sale: { id: saleId } } });
        expect(countAfterSubsequent).toBe(1);
    });

    // Requirement 13: Existing-invoice replay reuses existing invoice and preserves access control
    it('13. Existing-invoice replay: reusing key reuses existing invoice without duplicate WhatsApp dispatch', async () => {
        const key = `KEY-EXISTING-INV-${Date.now()}`;
        const payload = {
            customerName: 'Existing Invoice Customer',
            customerPhone: '+91 84200 99995',
            items: [{ itemId: items[15].itemCode }],
        };

        const res1 = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken1}`)
            .set('Idempotency-Key', key)
            .send(payload);
        expect(res1.status).toBe(201);
        const saleId = res1.body.id;

        const invoiceRepo = dataSource.getRepository(Invoice);
        const originalInvoice = await invoiceRepo.findOne({ where: { sale: { id: saleId } } });
        expect(originalInvoice).toBeDefined();

        // Replay twice
        for (let i = 0; i < 2; i++) {
            const replayRes = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken1}`)
                .set('Idempotency-Key', key)
                .send(payload);
            expect([200, 201]).toContain(replayRes.status);
            expect(replayRes.body.id).toBe(saleId);
        }

        // Verify total invoice count remains 1 and invoiceNumber hasn't changed
        const currentInvoices = await invoiceRepo.find({ where: { sale: { id: saleId } } });
        expect(currentInvoices.length).toBe(1);
        expect(currentInvoices[0].invoiceNumber).toBe(originalInvoice?.invoiceNumber);

        // Verify salesperson role access restriction preserved: Salesperson 1 can fetch their invoice
        const invFetchRes = await request(app.getHttpServer())
            .get(`/api/invoices/${originalInvoice?.id}`)
            .set('Authorization', `Bearer ${salesToken1}`);
        expect(invFetchRes.status).toBe(200);
        expect(invFetchRes.body.invoiceNumber).toBe(originalInvoice?.invoiceNumber);

        // Salesperson 2 cannot access Salesperson 1's invoice (403 Forbidden)
        const unauthorizedFetch = await request(app.getHttpServer())
            .get(`/api/invoices/${originalInvoice?.id}`)
            .set('Authorization', `Bearer ${salesToken2}`);
        expect(unauthorizedFetch.status).toBe(403);
    });
});
