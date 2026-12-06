import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { UserRole, LocationType, InventoryItemStatus } from '../src/common/enums.js';

describe('Stage 3 & Stage 4 End-to-End Tests', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;

    const ownerEmail = 'stage.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;

    const salesEmail = 'stage.sales@clothingstore.com';
    const salesPassword = 'SalesPassword123!';
    let salesToken: string;

    let storeLocationId: string;
    let godownLocationId: string;
    let testCategoryId: string;
    let testProductId: string;
    let receivedItemCodes: string[] = [];
    let receivedItemIds: string[] = [];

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

        // Ensure STORE and GODOWN are seeded
        await locationsService.seedInitialLocations();

        // Create test OWNER
        let owner = await usersService.findByEmail(ownerEmail);
        if (!owner) {
            owner = await usersService.create({
                email: ownerEmail,
                password: ownerPassword,
                fullName: 'Stage Test Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        // Create test SALES_PERSON
        let sales = await usersService.findByEmail(salesEmail);
        if (!sales) {
            sales = await usersService.create({
                email: salesEmail,
                password: salesPassword,
                fullName: 'Stage Test Salesperson',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        // Log in OWNER
        const ownerLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        expect(ownerLoginRes.status).toBe(200);
        ownerToken = ownerLoginRes.body.accessToken;

        // Log in SALES_PERSON
        const salesLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail, password: salesPassword });
        expect(salesLoginRes.status).toBe(200);
        salesToken = salesLoginRes.body.accessToken;
    });

    afterAll(async () => {
        await app.close();
    });

    // =========================================================================
    // STAGE 3: LOCATIONS MODULE
    // =========================================================================
    describe('Locations Module', () => {
        it('should list pre-seeded STORE and GODOWN locations', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/locations')
                .set('Authorization', `Bearer ${salesToken}`);

            expect(res.status).toBe(200);
            expect(Array.isArray(res.body)).toBe(true);

            const store = res.body.find((l: any) => l.type === LocationType.STORE);
            const godown = res.body.find((l: any) => l.type === LocationType.GODOWN);

            expect(store).toBeDefined();
            expect(godown).toBeDefined();

            storeLocationId = store.id;
            godownLocationId = godown.id;
        });

        it('should reject creating a second STORE (enforces 1 STORE & 1 GODOWN)', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/locations')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    code: 'LOC-STORE-2',
                    name: 'Duplicate Store',
                    type: LocationType.STORE,
                });

            expect(res.status).toBe(409);
            expect(res.body.message).toContain('already exists');
        });

        it('should block SALES_PERSON from creating locations (403 Forbidden)', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/locations')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    code: 'LOC-FAIL',
                    name: 'Sales Created Location',
                    type: LocationType.GODOWN,
                });

            expect(res.status).toBe(403);
        });
    });

    // =========================================================================
    // STAGE 3: CATEGORIES MODULE
    // =========================================================================
    describe('Categories Module', () => {
        const uniqueCategoryName = `Mens Wear ${Date.now()}`;

        it('should block SALES_PERSON from creating a category (403 Forbidden)', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/categories')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({ name: 'Unauthorized Category' });

            expect(res.status).toBe(403);
        });

        it('should allow OWNER to create a category', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/categories')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    name: uniqueCategoryName,
                    description: 'Shirts and trousers',
                });

            expect(res.status).toBe(201);
            expect(res.body.id).toBeDefined();
            expect(res.body.name).toBe(uniqueCategoryName);
            expect(res.body.isActive).toBe(true);

            testCategoryId = res.body.id;
        });

        it('should reject duplicate category name (409 Conflict)', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/categories')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ name: uniqueCategoryName });

            expect(res.status).toBe(409);
        });

        it('should allow both OWNER and SALES_PERSON to list categories', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/categories')
                .set('Authorization', `Bearer ${salesToken}`);

            expect(res.status).toBe(200);
            expect(Array.isArray(res.body)).toBe(true);
            const found = res.body.find((c: any) => c.id === testCategoryId);
            expect(found).toBeDefined();
        });

        it('should allow OWNER to update a category', async () => {
            const res = await request(app.getHttpServer())
                .patch(`/api/categories/${testCategoryId}`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ description: 'Updated category description' });

            expect(res.status).toBe(200);
            expect(res.body.description).toBe('Updated category description');
        });
    });

    // =========================================================================
    // STAGE 3: PRODUCTS MODULE
    // =========================================================================
    describe('Products Module', () => {
        const uniqueSku = `SKU-TSHIRT-${Date.now()}`;

        it('should block SALES_PERSON from creating a product (403 Forbidden)', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/products')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    sku: 'SKU-FAIL',
                    name: 'Salesperson Product',
                    categoryId: testCategoryId,
                    defaultSellingPrice: 499.00,
                });

            expect(res.status).toBe(403);
        });

        it('should allow OWNER to create a product with size and color', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/products')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    sku: uniqueSku,
                    name: 'Crew Neck Cotton T-Shirt',
                    categoryId: testCategoryId,
                    size: 'L',
                    color: 'Navy Blue',
                    defaultSellingPrice: 799.00,
                    description: '100% bio-washed cotton',
                });

            expect(res.status).toBe(201);
            expect(res.body.id).toBeDefined();
            expect(res.body.sku).toBe(uniqueSku);
            expect(res.body.name).toBe('Crew Neck Cotton T-Shirt');
            expect(res.body.size).toBe('L');
            expect(res.body.color).toBe('Navy Blue');
            expect(res.body.category.id).toBe(testCategoryId);

            testProductId = res.body.id;
        });

        it('should reject duplicate SKU (409 Conflict)', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/products')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    sku: uniqueSku,
                    name: 'Duplicate SKU Product',
                    categoryId: testCategoryId,
                    defaultSellingPrice: 799.00,
                });

            expect(res.status).toBe(409);
        });

        it('should allow SALES_PERSON to list and search products', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/products')
                .query({ search: uniqueSku })
                .set('Authorization', `Bearer ${salesToken}`);

            expect(res.status).toBe(200);
            expect(Array.isArray(res.body)).toBe(true);
            expect(res.body.length).toBe(1);
            expect(res.body[0].sku).toBe(uniqueSku);
        });
    });

    // =========================================================================
    // STAGE 3: USERS MODULE
    // =========================================================================
    describe('Users Module', () => {
        const newSalespersonEmail = `sales.new.${Date.now()}@clothingstore.com`;
        let createdUserId: string;

        it('should block SALES_PERSON from listing or creating users (403 Forbidden)', async () => {
            const listRes = await request(app.getHttpServer())
                .get('/api/users')
                .set('Authorization', `Bearer ${salesToken}`);
            expect(listRes.status).toBe(403);

            const createRes = await request(app.getHttpServer())
                .post('/api/users')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    email: 'unauth@clothingstore.com',
                    password: 'Password123!',
                    fullName: 'Unauthorized Salesperson',
                    role: UserRole.SALES_PERSON,
                });
            expect(createRes.status).toBe(403);
        });

        it('should allow OWNER to create a salesperson and NEVER expose password hash', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/users')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    email: newSalespersonEmail,
                    password: 'SecurePass123!',
                    fullName: 'New Hired Salesperson',
                    role: UserRole.SALES_PERSON,
                    isActive: true,
                });

            expect(res.status).toBe(201);
            expect(res.body.id).toBeDefined();
            expect(res.body.email).toBe(newSalespersonEmail.toLowerCase());
            expect(res.body.fullName).toBe('New Hired Salesperson');
            expect(res.body.role).toBe(UserRole.SALES_PERSON);
            // Password hash must NEVER be returned
            expect(res.body.passwordHash).toBeUndefined();

            createdUserId = res.body.id;
        });

        it('should allow OWNER to list users without password hashes', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/users')
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(res.status).toBe(200);
            expect(Array.isArray(res.body)).toBe(true);
            res.body.forEach((u: any) => {
                expect(u.passwordHash).toBeUndefined();
            });
        });

        it('should prevent OWNER from deleting their own account (400 Bad Request)', async () => {
            // Find current owner's ID
            const meRes = await request(app.getHttpServer())
                .get('/api/auth/me')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(meRes.status).toBe(200);

            const deleteRes = await request(app.getHttpServer())
                .delete(`/api/users/${meRes.body.id}`)
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(deleteRes.status).toBe(400);
            expect(deleteRes.body.message).toContain('cannot delete your own account');
        });
    });

    // =========================================================================
    // STAGE 4: INVENTORY RECEIVING & QR WORKFLOW
    // =========================================================================
    describe('Stage 4: Receiving and QR Workflow', () => {
        it('should block SALES_PERSON from receiving inventory (403 Forbidden)', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/inventory/receive')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    productId: testProductId,
                    locationId: godownLocationId,
                    quantity: 5,
                    unitPurchaseCost: 350.00,
                    unitSellingPrice: 799.00,
                });

            expect(res.status).toBe(403);
        });

        it('should allow OWNER to receive a batch of 5 units at GODOWN', async () => {
            const res = await request(app.getHttpServer())
                .post('/api/inventory/receive')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    productId: testProductId,
                    locationId: godownLocationId,
                    quantity: 5,
                    unitPurchaseCost: 350.00,
                    unitSellingPrice: 799.00,
                    supplierReference: 'BATCH-SURAT-001',
                });

            expect(res.status).toBe(201);

            // 1 ReceivingRecord created
            expect(res.body.receivingRecord).toBeDefined();
            expect(res.body.receivingRecord.receivingNumber).toMatch(/^RCV-\d{4}-\d{6}$/);
            expect(res.body.receivingRecord.quantity).toBe(5);
            expect(res.body.receivingRecord.supplierReference).toBe('BATCH-SURAT-001');

            // Exactly 5 InventoryItems created
            expect(res.body.items).toBeDefined();
            expect(res.body.items.length).toBe(5);

            // Verify sequential unique ITM item codes: ITM-YYMM-XXXXXXX
            const itemCodes: string[] = res.body.items.map((i: any) => i.itemCode);
            const uniqueSet = new Set(itemCodes);
            expect(uniqueSet.size).toBe(5);

            itemCodes.forEach(code => {
                expect(code).toMatch(/^ITM-\d{4}-\d{7}$/);
            });

            // Verify initial status is AVAILABLE
            res.body.items.forEach((item: any) => {
                expect(item.status).toBe(InventoryItemStatus.AVAILABLE);
                expect(item.sellingPriceAtReceipt).toBe('799.00');
                expect(item.purchaseCost).toBe('350.00');
                expect(item.qrData).toBe(item.itemCode);
            });

            receivedItemCodes = itemCodes;
            receivedItemIds = res.body.items.map((i: any) => i.id);
        });

        it('should allow QR scan lookup and NEVER mutate item status', async () => {
            const firstItemCode = receivedItemCodes[0];

            const scanRes = await request(app.getHttpServer())
                .get(`/api/inventory/scan/${firstItemCode}`)
                .set('Authorization', `Bearer ${salesToken}`);

            expect(scanRes.status).toBe(200);
            expect(scanRes.body.itemCode).toBe(firstItemCode);
            expect(scanRes.body.status).toBe(InventoryItemStatus.AVAILABLE);

            // Selling Location Rule: Since it is in GODOWN, it CANNOT be sold yet!
            expect(scanRes.body.canBeSold).toBe(false);
            expect(scanRes.body.cannotBeSoldReason.toUpperCase()).toContain('GODOWN');
            expect(scanRes.body.cannotBeSoldReason).toContain('STORE');

            // Confidentiality: SALES_PERSON must NOT see purchaseCost
            expect(scanRes.body.purchaseCost).toBeUndefined();

            // Verify status in DB did NOT change
            const recheckRes = await request(app.getHttpServer())
                .get(`/api/inventory/scan/${firstItemCode}`)
                .set('Authorization', `Bearer ${salesToken}`);

            expect(recheckRes.status).toBe(200);
            expect(recheckRes.body.status).toBe(InventoryItemStatus.AVAILABLE);
        });

        it('should expose purchaseCost to OWNER during QR scan lookup', async () => {
            const firstItemCode = receivedItemCodes[0];

            const scanRes = await request(app.getHttpServer())
                .get(`/api/inventory/scan/${firstItemCode}`)
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(scanRes.status).toBe(200);
            expect(scanRes.body.purchaseCost).toBe('350.00');
        });

        it('should block SALES_PERSON from transferring items between locations (403 Forbidden)', async () => {
            const firstItemId = receivedItemIds[0];

            const res = await request(app.getHttpServer())
                .patch(`/api/inventory/${firstItemId}/transfer`)
                .set('Authorization', `Bearer ${salesToken}`)
                .send({ destinationLocationId: storeLocationId });

            expect(res.status).toBe(403);
        });

        it('should allow OWNER to transfer item from GODOWN to STORE and record persistent transfer history', async () => {
            const firstItemId = receivedItemIds[0];

            const res = await request(app.getHttpServer())
                .patch(`/api/inventory/${firstItemId}/transfer`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ destinationLocationId: storeLocationId });

            expect(res.status).toBe(200);
            expect(res.body.currentLocation.type).toBe(LocationType.STORE);
            expect(res.body.transferId).toBeDefined();

            // Verify persistent transfer history recorded atomically
            const historyRes = await request(app.getHttpServer())
                .get('/api/inventory/transfers')
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(historyRes.status).toBe(200);
            expect(historyRes.body.transfers).toBeDefined();
            expect(historyRes.body.total).toBeGreaterThanOrEqual(1);

            const transferEntry = historyRes.body.transfers.find(
                (t: any) => t.inventoryItem?.id === firstItemId,
            );
            expect(transferEntry).toBeDefined();
            expect(transferEntry.sourceLocation.type).toBe(LocationType.GODOWN);
            expect(transferEntry.destinationLocation.type).toBe(LocationType.STORE);
            expect(transferEntry.transferredByUser.email).toBe(ownerEmail);
            expect(transferEntry.transferredAt).toBeDefined();
            // Ensure sensitive fields stripped
            expect(transferEntry.transferredByUser.passwordHash).toBeUndefined();
            expect(transferEntry.inventoryItem.purchaseCost).toBeUndefined();
        });

        it('should block SALES_PERSON from accessing transfer history (403 Forbidden)', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/inventory/transfers')
                .set('Authorization', `Bearer ${salesToken}`);

            expect(res.status).toBe(403);
        });

        it('should reject transferring item to the location it is already at (400 Bad Request)', async () => {
            const firstItemId = receivedItemIds[0];

            // Item is currently at STORE, trying to transfer to STORE again
            const res = await request(app.getHttpServer())
                .patch(`/api/inventory/${firstItemId}/transfer`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ destinationLocationId: storeLocationId });

            expect(res.status).toBe(400);
            expect(res.body.message).toContain('already located at');
        });

        it('should now allow item to be sold after transfer to STORE', async () => {
            const firstItemCode = receivedItemCodes[0];

            const scanRes = await request(app.getHttpServer())
                .get(`/api/inventory/scan/${firstItemCode}`)
                .set('Authorization', `Bearer ${salesToken}`);

            expect(scanRes.status).toBe(200);
            expect(scanRes.body.location.type).toBe(LocationType.STORE);
            // NOW it can be sold!
            expect(scanRes.body.canBeSold).toBe(true);
            expect(scanRes.body.cannotBeSoldReason).toBeNull();
        });

        it('should reflect accurate stock counts in GET /api/inventory/summary', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/inventory/summary')
                .set('Authorization', `Bearer ${salesToken}`);

            expect(res.status).toBe(200);
            expect(Array.isArray(res.body)).toBe(true);

            const productSummary = res.body.find((p: any) => p.productId === testProductId);
            expect(productSummary).toBeDefined();

            // 1 transferred to STORE, 4 remaining in GODOWN, total 5
            expect(productSummary.storeQty).toBe(1);
            expect(productSummary.godownQty).toBe(4);
            expect(productSummary.totalQty).toBe(5);
        });

        it('should prevent accidental deletion of location containing inventory (409 Conflict)', async () => {
            const res = await request(app.getHttpServer())
                .delete(`/api/locations/${godownLocationId}`)
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(res.status).toBe(409);
            expect(res.body.message).toContain('inventory item(s) reference it');
        });

        it('should prevent accidental deletion of product with inventory (409 Conflict)', async () => {
            const res = await request(app.getHttpServer())
                .delete(`/api/products/${testProductId}`)
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(res.status).toBe(409);
            expect(res.body.message).toContain('inventory item(s)');
        });

        it('should prevent accidental deletion of category with products (409 Conflict)', async () => {
            const res = await request(app.getHttpServer())
                .delete(`/api/categories/${testCategoryId}`)
                .set('Authorization', `Bearer ${ownerToken}`);

            expect(res.status).toBe(409);
            expect(res.body.message).toContain('associated product(s)');
        });
    });
});
