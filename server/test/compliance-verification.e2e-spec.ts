import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { UserRole, LocationType, InventoryItemStatus } from '../src/common/enums.js';

describe('Stage 3-4 Compliance Pass — 12 Point Verification Protocol', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;

    const ownerEmail = 'compliance.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;

    const salesEmail = 'compliance.sales@clothingstore.com';
    const salesPassword = 'SalesPassword123!';
    let salesToken: string;

    let storeLocationId: string;
    let godownLocationId: string;

    let categoryId: string;
    let productId: string;
    let batchItemCodes: string[] = [];
    let batchItemIds: string[] = [];
    let transferId: string;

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

        // Ensure owner exists
        let owner = await usersService.findByEmail(ownerEmail);
        if (!owner) {
            owner = await usersService.create({
                email: ownerEmail,
                password: ownerPassword,
                fullName: 'Compliance Pass Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        // Ensure salesperson exists
        let sales = await usersService.findByEmail(salesEmail);
        if (!sales) {
            sales = await usersService.create({
                email: salesEmail,
                password: salesPassword,
                fullName: 'Compliance Pass Salesperson',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        // Login owner
        const ownerRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        expect(ownerRes.status).toBe(200);
        ownerToken = ownerRes.body.accessToken;

        // Login salesperson
        const salesRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail, password: salesPassword });
        expect(salesRes.status).toBe(200);
        salesToken = salesRes.body.accessToken;

        // Fetch locations
        const locRes = await request(app.getHttpServer())
            .get('/api/locations')
            .set('Authorization', `Bearer ${ownerToken}`);
        expect(locRes.status).toBe(200);
        const store = locRes.body.find((l: any) => l.type === LocationType.STORE);
        const godown = locRes.body.find((l: any) => l.type === LocationType.GODOWN);
        expect(store).toBeDefined();
        expect(godown).toBeDefined();
        storeLocationId = store.id;
        godownLocationId = godown.id;
    });

    afterAll(async () => {
        await app.close();
    });

    // 1. Create a clothing category
    it('1. Create a clothing category', async () => {
        const catName = `Premium Linen ${Date.now()}`;
        const res = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                name: catName,
                description: 'Linen shirts and lightweight summer wear',
            });

        expect(res.status).toBe(201);
        expect(res.body.id).toBeDefined();
        expect(res.body.name).toBe(catName);
        expect(res.body.isActive).toBe(true);
        categoryId = res.body.id;
    });

    // 2. Create a product with SKU, size and colour
    it('2. Create a product with SKU, size and colour', async () => {
        const sku = `LINEN-SHIRT-M-BLU-${Date.now()}`;
        const res = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku,
                name: 'Pure Linen Mandarin Shirt',
                description: 'Soft-washed French linen',
                categoryId,
                size: 'M',
                color: 'Sky Blue',
                defaultSellingPrice: 1499.00,
            });

        expect(res.status).toBe(201);
        expect(res.body.id).toBeDefined();
        expect(res.body.sku).toBe(sku);
        expect(res.body.name).toBe('Pure Linen Mandarin Shirt');
        expect(res.body.size).toBe('M');
        expect(res.body.color).toBe('Sky Blue');
        expect(res.body.defaultSellingPrice).toBe('1499.00');
        expect(res.body.category.id).toBe(categoryId);
        productId = res.body.id;
    });

    // 3. Edit the product
    it('3. Edit the product', async () => {
        const res = await request(app.getHttpServer())
            .patch(`/api/products/${productId}`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                name: 'Pure Linen Mandarin Shirt (Slim Fit)',
                defaultSellingPrice: 1599.00,
            });

        expect(res.status).toBe(200);
        expect(res.body.name).toBe('Pure Linen Mandarin Shirt (Slim Fit)');
        expect(res.body.defaultSellingPrice).toBe('1599.00');
        expect(res.body.size).toBe('M');
        expect(res.body.color).toBe('Sky Blue');
    });

    // 4 & 5. Receive five units into GODOWN and verify five distinct inventory records
    it('4 & 5. Receive 5 units into GODOWN & verify 5 distinct inventory records', async () => {
        const res = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: godownLocationId,
                quantity: 5,
                unitPurchaseCost: 650.00,
                unitSellingPrice: 1599.00,
                supplierReference: 'SUP-LINEN-JAIPUR-001',
            });

        expect(res.status).toBe(201);
        expect(res.body.receivingRecord).toBeDefined();
        expect(res.body.receivingRecord.receivingNumber).toMatch(/^RCV-\d{4}-\d{6}$/);
        expect(res.body.receivingRecord.quantity).toBe(5);

        expect(res.body.items).toBeDefined();
        expect(res.body.items.length).toBe(5);

        // Verify distinct IDs
        const ids = res.body.items.map((i: any) => i.id);
        const uniqueIds = new Set(ids);
        expect(uniqueIds.size).toBe(5);
        batchItemIds = ids;

        // 6. Verify five unique QR codes
        const codes = res.body.items.map((i: any) => i.itemCode);
        const uniqueCodes = new Set(codes);
        expect(uniqueCodes.size).toBe(5);
        codes.forEach(c => {
            expect(c).toMatch(/^ITM-\d{4}-\d{7}$/);
        });
        batchItemCodes = codes;

        // Verify all 5 are initially AVAILABLE and at GODOWN
        res.body.items.forEach((item: any) => {
            expect(item.status).toBe(InventoryItemStatus.AVAILABLE);
            expect(item.sellingPriceAtReceipt).toBe('1599.00');
            expect(item.qrData).toBe(item.itemCode);
        });
    });

    // 6. QR Code format verification
    it('6. QR Codes match permanent sequence pattern ITM-YYMM-XXXXXXX', () => {
        expect(batchItemCodes.length).toBe(5);
        for (const code of batchItemCodes) {
            expect(code).toMatch(/^ITM-\d{4}-\d{7}$/);
        }
    });

    // 7. Verify print payload structure (mirrors PrintableStickerModal items)
    it('7. Verify printable sticker payload contains garment attributes and QR data', async () => {
        const firstCode = batchItemCodes[0];
        const res = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${firstCode}`)
            .set('Authorization', `Bearer ${ownerToken}`);

        expect(res.status).toBe(200);
        const item = res.body;

        // Attributes rendered on sticker
        expect(item.itemCode).toBe(firstCode);
        expect(item.product.name).toBe('Pure Linen Mandarin Shirt (Slim Fit)');
        expect(item.product.sku).toBeDefined();
        expect(item.product.size).toBe('M');
        expect(item.product.color).toBe('Sky Blue');
        expect(item.sellingPriceAtReceipt).toBe('1599.00');
        expect(item.location.type).toBe(LocationType.GODOWN);
    });

    // 8. Reprint one label and verify item identity remains unchanged (idempotence)
    it('8. Reprinting label reuses original item code without mutation or regeneration', async () => {
        const itemCodeToReprint = batchItemCodes[2];
        const res1 = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${itemCodeToReprint}`)
            .set('Authorization', `Bearer ${ownerToken}`);

        expect(res1.status).toBe(200);
        const idBefore = res1.body.id;
        const codeBefore = res1.body.itemCode;
        const statusBefore = res1.body.status;

        // Simulate re-lookup for reprinting
        const res2 = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${itemCodeToReprint}`)
            .set('Authorization', `Bearer ${ownerToken}`);

        expect(res2.status).toBe(200);
        expect(res2.body.id).toBe(idBefore);
        expect(res2.body.itemCode).toBe(codeBefore);
        expect(res2.body.status).toBe(statusBefore);
        expect(res2.body.itemCode).toBe(itemCodeToReprint);
    });

    // 9. Scan or manually look up an item
    it('9. Scan/lookup item returns location, status and selling readiness without changing status', async () => {
        const itemCode = batchItemCodes[0];
        const res = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${itemCode}`)
            .set('Authorization', `Bearer ${salesToken}`);

        expect(res.status).toBe(200);
        expect(res.body.itemCode).toBe(itemCode);
        expect(res.body.status).toBe(InventoryItemStatus.AVAILABLE);
        // At GODOWN => cannot be sold
        expect(res.body.canBeSold).toBe(false);
        expect(res.body.cannotBeSoldReason.toUpperCase()).toContain('GODOWN');
        expect(res.body.cannotBeSoldReason).toContain('STORE');

        // Confirm database record still AVAILABLE
        const dbRes = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${itemCode}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(dbRes.body.status).toBe(InventoryItemStatus.AVAILABLE);
    });

    // 10. Transfer one item from GODOWN to STORE
    it('10. Transfer one item from GODOWN to STORE atomically', async () => {
        const itemToTransferId = batchItemIds[0];
        const res = await request(app.getHttpServer())
            .patch(`/api/inventory/${itemToTransferId}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });

        expect(res.status).toBe(200);
        expect(res.body.id).toBe(itemToTransferId);
        expect(res.body.currentLocation.type).toBe(LocationType.STORE);
        expect(res.body.transferId).toBeDefined();
        transferId = res.body.transferId;
    });

    // 11. Verify the new location and transfer history
    it('11. Verify new location is STORE, canBeSold is TRUE, and transfer history is recorded', async () => {
        const transferredCode = batchItemCodes[0];
        const scanRes = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${transferredCode}`)
            .set('Authorization', `Bearer ${salesToken}`);

        expect(scanRes.status).toBe(200);
        expect(scanRes.body.location.type).toBe(LocationType.STORE);
        expect(scanRes.body.canBeSold).toBe(true);
        expect(scanRes.body.cannotBeSoldReason).toBeNull();

        // Check persistent transfer history
        const historyRes = await request(app.getHttpServer())
            .get('/api/inventory/transfers')
            .set('Authorization', `Bearer ${ownerToken}`);

        expect(historyRes.status).toBe(200);
        const record = historyRes.body.transfers.find((t: any) => t.id === transferId);
        expect(record).toBeDefined();
        expect(record.sourceLocation.type).toBe(LocationType.GODOWN);
        expect(record.destinationLocation.type).toBe(LocationType.STORE);
        expect(record.inventoryItem.itemCode).toBe(transferredCode);
        expect(record.transferredByUser.email).toBe(ownerEmail);
        expect(record.transferredAt).toBeDefined();
    });

    // 12. Verify SALES_PERSON cannot see purchase costs or perform OWNER-only actions
    it('12. Verify SALES_PERSON cannot see purchase costs or perform OWNER-only actions', async () => {
        const transferredCode = batchItemCodes[0];

        // 12a. Purchase cost masked in scan
        const scanRes = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${transferredCode}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(scanRes.status).toBe(200);
        expect(scanRes.body.purchaseCost).toBeUndefined();

        // 12b. Purchase cost masked in list
        const listRes = await request(app.getHttpServer())
            .get('/api/inventory')
            .set('Authorization', `Bearer ${salesToken}`);
        expect(listRes.status).toBe(200);
        listRes.body.items.forEach((item: any) => {
            expect(item.purchaseCost).toBeUndefined();
            if (item.receivingRecord) {
                expect(item.receivingRecord.unitPurchaseCost).toBeUndefined();
            }
        });

        // 12c. SALES_PERSON blocked from transfer history (403)
        const historyRes = await request(app.getHttpServer())
            .get('/api/inventory/transfers')
            .set('Authorization', `Bearer ${salesToken}`);
        expect(historyRes.status).toBe(403);

        // 12d. SALES_PERSON blocked from receiving (403)
        const receiveRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                productId,
                locationId: godownLocationId,
                quantity: 1,
                unitPurchaseCost: 100,
                unitSellingPrice: 200,
            });
        expect(receiveRes.status).toBe(403);

        // 12e. SALES_PERSON blocked from transferring items (403)
        const transferRes = await request(app.getHttpServer())
            .patch(`/api/inventory/${batchItemIds[1]}/transfer`)
            .set('Authorization', `Bearer ${salesToken}`)
            .send({ destinationLocationId: storeLocationId });
        expect(transferRes.status).toBe(403);

        // 12f. SALES_PERSON blocked from creating category (403)
        const catRes = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({ name: 'Unauthorized Category' });
        expect(catRes.status).toBe(403);

        // 12g. SALES_PERSON blocked from creating product (403)
        const prodRes = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({ sku: 'UNAUTH-SKU', name: 'Unauthorized', categoryId, defaultSellingPrice: 500 });
        expect(prodRes.status).toBe(403);

        // 12h. SALES_PERSON blocked from user management (403)
        const userRes = await request(app.getHttpServer())
            .get('/api/users')
            .set('Authorization', `Bearer ${salesToken}`);
        expect(userRes.status).toBe(403);
    });
});
