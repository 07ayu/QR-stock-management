import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { UserRole, LocationType, DiscountType } from '../src/common/enums.js';

describe('Stage 6.5: Sale-Level Discount Implementation E2E', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;

    const ownerEmail = 'stage65.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;

    const salesEmail = 'stage65.sales@clothingstore.com';
    const salesPassword = 'SalesPassword123!';
    let salesToken: string;

    let storeLocationId: string;
    let categoryId: string;
    let productId: string;

    // Helper to receive items directly at STORE for sales testing
    const receiveItemAtStore = async (sku: string, cost: number, price: number): Promise<string> => {
        const res = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 1,
                unitPurchaseCost: cost,
                unitSellingPrice: price,
            });
        expect(res.status).toBe(201);
        return res.body.items[0].itemCode;
    };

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

        await locationsService.seedInitialLocations();

        // 1. Create or get test users
        let owner = await usersService.findByEmail(ownerEmail);
        if (!owner) {
            owner = await usersService.create({
                email: ownerEmail,
                password: ownerPassword,
                fullName: 'Stage 6.5 Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        let sales = await usersService.findByEmail(salesEmail);
        if (!sales) {
            sales = await usersService.create({
                email: salesEmail,
                password: salesPassword,
                fullName: 'Stage 6.5 Salesperson',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        // Login owner
        const ownerLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        ownerToken = ownerLoginRes.body.accessToken;

        // Login salesperson
        const salesLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail, password: salesPassword });
        salesToken = salesLoginRes.body.accessToken;

        // Fetch STORE location
        const locationsRes = await request(app.getHttpServer())
            .get('/api/locations')
            .set('Authorization', `Bearer ${ownerToken}`);
        const storeLoc = locationsRes.body.find((l: any) => l.type === LocationType.STORE);
        storeLocationId = storeLoc.id;

        // Create test Category
        const catRes = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                name: `Discount Tests Cat ${Date.now()}`,
                description: 'Categories for Stage 6.5 discount E2E',
            });
        categoryId = catRes.body.id;

        // Create test Product
        const prodRes = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku: `SKU-DISC-${Date.now()}`,
                name: 'Discountable Denim Jacket',
                description: 'Outerwear for discount tests',
                categoryId,
                size: 'L',
                color: 'Navy',
                defaultSellingPrice: 2000.00,
            });
        productId = prodRes.body.id;
    });

    afterAll(async () => {
        await app.close();
    });

    describe('1. Role Authorization for Discounts', () => {
        it('should allow OWNER to apply percentage discount (10%)', async () => {
            const itemCode = await receiveItemAtStore('SKU-1', 500, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Rahul Verma',
                    customerPhone: '+91 98765 11111',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 10,
                });

            expect(res.status).toBe(201);
            expect(res.body.subtotal).toBe('1000.00');
            expect(res.body.discountType).toBe(DiscountType.PERCENTAGE);
            expect(res.body.discountValue).toBe('10.00');
            expect(res.body.discountAmount).toBe('100.00');
            expect(res.body.totalAmount).toBe('900.00');
            expect(res.body.totalCost).toBe('500.00');
            expect(res.body.grossProfit).toBe('400.00'); // 900 - 500 = 400
        });

        it('should allow OWNER to apply fixed amount discount (₹250)', async () => {
            const itemCode = await receiveItemAtStore('SKU-2', 600, 1500);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Priya Sharma',
                    customerPhone: '+91 98765 22222',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: 250,
                });

            expect(res.status).toBe(201);
            expect(res.body.subtotal).toBe('1500.00');
            expect(res.body.discountType).toBe(DiscountType.FIXED_AMOUNT);
            expect(res.body.discountValue).toBe('250.00');
            expect(res.body.discountAmount).toBe('250.00');
            expect(res.body.totalAmount).toBe('1250.00');
            expect(res.body.totalCost).toBe('600.00');
            expect(res.body.grossProfit).toBe('650.00'); // 1250 - 600 = 650
        });

        it('should strictly reject SALES_PERSON attempting to apply percentage discount (403 Forbidden)', async () => {
            const itemCode = await receiveItemAtStore('SKU-3', 400, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    customerName: 'Unauthorized Customer',
                    customerPhone: '+91 98765 33333',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 15,
                });

            expect(res.status).toBe(403);
            expect(res.body.message).toMatch(/Salespeople are not authorized to apply discounts/);
        });

        it('should strictly reject SALES_PERSON attempting to apply fixed discount (403 Forbidden)', async () => {
            const itemCode = await receiveItemAtStore('SKU-4', 400, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    customerName: 'Unauthorized Customer 2',
                    customerPhone: '+91 98765 44444',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: 100,
                });

            expect(res.status).toBe(403);
            expect(res.body.message).toMatch(/Salespeople are not authorized to apply discounts/);
        });

        it('should allow SALES_PERSON to complete normal sale without discount', async () => {
            const itemCode = await receiveItemAtStore('SKU-5', 400, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    customerName: 'Authorized Normal Customer',
                    customerPhone: '+91 98765 55555',
                    items: [{ itemId: itemCode }],
                });

            expect(res.status).toBe(201);
            expect(res.body.subtotal).toBe('1000.00');
            expect(res.body.discountAmount).toBe('0.00');
            expect(res.body.totalAmount).toBe('1000.00');
            // Confidential data sanitized for SALES_PERSON
            expect(res.body.totalCost).toBeUndefined();
            expect(res.body.grossProfit).toBeUndefined();
        });
    });

    describe('2. Discount Input Validation', () => {
        it('should reject percentage discount exceeding 100% (400 Bad Request)', async () => {
            const itemCode = await receiveItemAtStore('SKU-V1', 300, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Over % Customer',
                    customerPhone: '+91 98765 66666',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 105,
                });

            expect(res.status).toBe(400);
            expect(res.body.message).toMatch(/Percentage discount cannot exceed 100%/);
        });

        it('should reject negative discount value (400 Bad Request)', async () => {
            const itemCode = await receiveItemAtStore('SKU-V2', 300, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Negative Discount Customer',
                    customerPhone: '+91 98765 77777',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: -50,
                });

            expect(res.status).toBe(400);
            const msg = JSON.stringify(res.body.message);
            expect(msg).toMatch(/cannot be negative/);
        });

        it('should reject fixed discount exceeding sale subtotal (400 Bad Request)', async () => {
            const itemCode = await receiveItemAtStore('SKU-V3', 300, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Excess Discount Customer',
                    customerPhone: '+91 98765 88888',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: 1200, // Subtotal is 1000
                });

            expect(res.status).toBe(400);
            const msg = JSON.stringify(res.body.message);
            expect(msg).toMatch(/cannot exceed the sale subtotal/);
        });

        it('should reject discount value with more than 2 decimal places (400 Bad Request)', async () => {
            const itemCode = await receiveItemAtStore('SKU-V4', 300, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Precision Customer',
                    customerPhone: '+91 98765 99999',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 10.123,
                });

            expect(res.status).toBe(400);
            const msg = JSON.stringify(res.body.message);
            expect(msg).toMatch(/at most 2 decimal places|more than 2 decimal places/);
        });

        it('should reject discountValue provided without discountType (400 Bad Request)', async () => {
            const itemCode = await receiveItemAtStore('SKU-V5', 300, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Missing Type Customer',
                    customerPhone: '+91 98765 00001',
                    items: [{ itemId: itemCode }],
                    discountValue: 50,
                });

            expect(res.status).toBe(400);
            expect(res.body.message).toMatch(/discountType must be specified/);
        });

        it('should reject invalid discount type (400 Bad Request)', async () => {
            const itemCode = await receiveItemAtStore('SKU-V6', 300, 1000);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Invalid Type Customer',
                    customerPhone: '+91 98765 00002',
                    items: [{ itemId: itemCode }],
                    discountType: 'BOGO_SPECIAL',
                    discountValue: 50,
                });

            expect(res.status).toBe(400);
        });
    });

    describe('3. Financial Correctness, Snapshots, and Proportional Allocation', () => {
        it('should allow 100% discount resulting in 0 payable amount', async () => {
            const itemCode = await receiveItemAtStore('SKU-F1', 400, 800);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Free Customer',
                    customerPhone: '+91 98765 00003',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 100,
                });

            expect(res.status).toBe(201);
            expect(res.body.subtotal).toBe('800.00');
            expect(res.body.discountAmount).toBe('800.00');
            expect(res.body.totalAmount).toBe('0.00');
            expect(res.body.totalCost).toBe('400.00');
            expect(res.body.grossProfit).toBe('-400.00'); // 0 - 400 = -400
        });

        it('should allow fixed discount exactly equal to subtotal resulting in 0 payable amount', async () => {
            const itemCode = await receiveItemAtStore('SKU-F2', 300, 600);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Exact Fixed Customer',
                    customerPhone: '+91 98765 00004',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: 600,
                });

            expect(res.status).toBe(201);
            expect(res.body.subtotal).toBe('600.00');
            expect(res.body.discountAmount).toBe('600.00');
            expect(res.body.totalAmount).toBe('0.00');
        });

        it('should correctly allocate discount proportionally and assign rounding remainder to final item', async () => {
            // Three items: 100, 100, 100 -> subtotal 300
            // Fixed discount: 10
            // Item 1: 3.33, Item 2: 3.33, Item 3: 3.34
            const code1 = await receiveItemAtStore('SKU-A1', 40, 100);
            const code2 = await receiveItemAtStore('SKU-A2', 40, 100);
            const code3 = await receiveItemAtStore('SKU-A3', 40, 100);

            const res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Multi Item Discount',
                    customerPhone: '+91 98765 00005',
                    items: [
                        { itemId: code1 },
                        { itemId: code2 },
                        { itemId: code3 },
                    ],
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: 10,
                });

            expect(res.status).toBe(201);
            expect(res.body.subtotal).toBe('300.00');
            expect(res.body.discountAmount).toBe('10.00');
            expect(res.body.totalAmount).toBe('290.00');

            const item1 = res.body.items[0];
            const item2 = res.body.items[1];
            const item3 = res.body.items[2];

            expect(item1.allocatedDiscount).toBe('3.33');
            expect(item2.allocatedDiscount).toBe('3.33');
            expect(item3.allocatedDiscount).toBe('3.34'); // Deterministic remainder

            const sumAllocated = Number(item1.allocatedDiscount) + Number(item2.allocatedDiscount) + Number(item3.allocatedDiscount);
            expect(sumAllocated.toFixed(2)).toBe('10.00');

            // Gross profit:
            // Net revenue = 290.00, total cost = 120.00 -> gross profit = 170.00
            expect(res.body.totalCost).toBe('120.00');
            expect(res.body.grossProfit).toBe('170.00');
        });

        it('should embed the immutable financial breakdown in the generated Invoice payload', async () => {
            const itemCode = await receiveItemAtStore('SKU-INV-1', 400, 1500);

            const saleRes = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    customerName: 'Invoice Discount Customer',
                    customerPhone: '+91 98765 00006',
                    items: [{ itemId: itemCode }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 15, // 15% of 1500 = 225
                });

            expect(saleRes.status).toBe(201);
            const saleId = saleRes.body.id;

            // Fetch linked invoice
            const invRes = await request(app.getHttpServer())
                .get(`/api/invoices/sale/${saleId}`)
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(invRes.status).toBe(200);
            const payload = invRes.body.invoicePayload;

            expect(payload.subtotal).toBe('1500.00');
            expect(payload.discountType).toBe(DiscountType.PERCENTAGE);
            expect(payload.discountValue).toBe('15.00');
            expect(payload.discountAmount).toBe('225.00');
            expect(payload.finalPayableAmount).toBe('1275.00');
        });
    });
});
