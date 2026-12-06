import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { UserRole, LocationType, InventoryItemStatus } from '../src/common/enums.js';

describe('Stage 5: Transactional Sales & Checkout E2E Tests', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;

    const ownerEmail = 'stage5.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;

    const salesEmail = 'stage5.sales@clothingstore.com';
    const salesPassword = 'SalesPassword123!';
    let salesToken: string;

    const salesEmail2 = 'stage5.sales2@clothingstore.com';
    const salesPassword2 = 'SalesPassword123!';
    let salesToken2: string;

    let storeLocationId: string;
    let godownLocationId: string;
    let categoryId: string;
    let productId: string;

    // Items for testing
    let storeItemId1: string;
    let storeItemCode1: string;

    let storeItemId2: string;
    let storeItemCode2: string;

    let storeItemId3: string;
    let storeItemCode3: string;

    let godownItemId: string;
    let godownItemCode: string;

    let damagedItemId: string;
    let damagedItemCode: string;

    let concurrentItemId: string;
    let concurrentItemCode: string;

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
                fullName: 'Stage 5 Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        let sales = await usersService.findByEmail(salesEmail);
        if (!sales) {
            sales = await usersService.create({
                email: salesEmail,
                password: salesPassword,
                fullName: 'Stage 5 Salesperson',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        let sales2 = await usersService.findByEmail(salesEmail2);
        if (!sales2) {
            sales2 = await usersService.create({
                email: salesEmail2,
                password: salesPassword2,
                fullName: 'Stage 5 Salesperson 2',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        // Login owner
        const ownerLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        ownerToken = ownerLoginRes.body.accessToken;

        // Login salesperson 1
        const salesLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail, password: salesPassword });
        salesToken = salesLoginRes.body.accessToken;

        // Login salesperson 2
        const salesLoginRes2 = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail2, password: salesPassword2 });
        salesToken2 = salesLoginRes2.body.accessToken;

        // Get Store & Godown locations
        const locRes = await request(app.getHttpServer())
            .get('/api/locations')
            .set('Authorization', `Bearer ${ownerToken}`);
        const store = locRes.body.find((l: any) => l.type === LocationType.STORE);
        const godown = locRes.body.find((l: any) => l.type === LocationType.GODOWN);
        storeLocationId = store.id;
        godownLocationId = godown.id;

        // Create Category
        const catRes = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ name: `Stage 5 Apparel ${Date.now()}` });
        categoryId = catRes.body.id;

        // Create Product (cost: 400, sellingPrice: 999)
        const prodRes = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku: `SKU-STAGE5-${Date.now()}`,
                name: 'Cotton Oxford Shirt',
                categoryId,
                size: 'L',
                color: 'Navy',
                defaultSellingPrice: 999.00,
            });
        productId = prodRes.body.id;

        // Receive batch of 6 items into GODOWN (purchase cost: 400.00, selling price: 999.00)
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: godownLocationId,
                quantity: 6,
                unitPurchaseCost: 400.00,
                unitSellingPrice: 999.00,
            });

        const items = rcvRes.body.items;
        // Transfer items 0, 1, 2, and 5 to STORE
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[0].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        storeItemId1 = items[0].id;
        storeItemCode1 = items[0].itemCode;

        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[1].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        storeItemId2 = items[1].id;
        storeItemCode2 = items[1].itemCode;

        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[2].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        storeItemId3 = items[2].id;
        storeItemCode3 = items[2].itemCode;

        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[5].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        concurrentItemId = items[5].id;
        concurrentItemCode = items[5].itemCode;

        // Item 3 stays in GODOWN
        godownItemId = items[3].id;
        godownItemCode = items[3].itemCode;

        // Item 4 transfer to STORE then mark DAMAGED
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[4].id}/transfer`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ destinationLocationId: storeLocationId });
        await request(app.getHttpServer())
            .patch(`/api/inventory/${items[4].id}/status`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ status: InventoryItemStatus.DAMAGED });
        damagedItemId = items[4].id;
        damagedItemCode = items[4].itemCode;
    });

    afterAll(async () => {
        await app.close();
    });

    // 1. Successful sale of one available STORE item
    it('1. Successful sale of one available STORE item', async () => {
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Aarav Sharma',
                customerPhone: '+91 98765 00001',
                items: [{ itemId: storeItemCode1, salePrice: 999.00 }],
            });

        expect(res.status).toBe(201);
        expect(res.body.saleNumber).toMatch(/^SALE-\d{4}-\d{6}$/);
        expect(res.body.customerName).toBe('Aarav Sharma');
        expect(res.body.customerPhone).toBe('+91 98765 00001');
        expect(res.body.totalAmount).toBe('999.00');
        expect(res.body.items.length).toBe(1);
        expect(res.body.items[0].salePrice).toBe('999.00');

        // Verify physical item status is now SOLD
        const scanRes = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${storeItemCode1}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(scanRes.body.status).toBe(InventoryItemStatus.SOLD);
        expect(scanRes.body.canBeSold).toBe(false);
    });

    // 2. Successful multi-item sale
    it('2. Successful multi-item sale', async () => {
        // Prepare two fresh items at STORE
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 2,
                unitPurchaseCost: 400.00,
                unitSellingPrice: 999.00,
            });

        const multi1 = rcvRes.body.items[0];
        const multi2 = rcvRes.body.items[1];

        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Neha Verma',
                customerPhone: '+91 98765 00002',
                items: [
                    { itemId: multi1.id },
                    { itemId: multi2.itemCode },
                ],
            });

        expect(res.status).toBe(201);
        expect(res.body.items.length).toBe(2);
        expect(res.body.totalAmount).toBe('1998.00'); // 999 + 999 = 1998.00

        // Both items must be SOLD
        const scan1 = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${multi1.itemCode}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(scan1.body.status).toBe(InventoryItemStatus.SOLD);

        const scan2 = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${multi2.itemCode}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(scan2.body.status).toBe(InventoryItemStatus.SOLD);
    });

    // 3. Sale of a GODOWN item rejected
    it('3. Sale of a GODOWN item rejected (400 Bad Request)', async () => {
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Karan Singh',
                customerPhone: '+91 98765 00003',
                items: [{ itemId: godownItemCode }],
            });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain('must be transferred to STORE before sale');

        // Item still AVAILABLE in GODOWN
        const scanRes = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${godownItemCode}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(scanRes.body.status).toBe(InventoryItemStatus.AVAILABLE);
    });

    // 4. Sale of a DAMAGED item rejected
    it('4. Sale of a DAMAGED item rejected (400 Bad Request)', async () => {
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Karan Singh',
                customerPhone: '+91 98765 00004',
                items: [{ itemId: damagedItemCode }],
            });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain('not available for sale');
        expect(res.body.message).toContain('DAMAGED');
    });

    // 5. Sale of an already SOLD item rejected
    it('5. Sale of an already SOLD item rejected (400 Bad Request)', async () => {
        // storeItemCode1 was sold in test 1
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Repeat Buyer',
                customerPhone: '+91 98765 00005',
                items: [{ itemId: storeItemCode1 }],
            });

        expect(res.status).toBe(400);
        expect(res.body.message).toContain('already been SOLD');
    });

    // 6. Invalid item code rejected
    it('6. Invalid item code rejected (404 Not Found)', async () => {
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Ghost Buyer',
                customerPhone: '+91 98765 00006',
                items: [{ itemId: 'ITM-9999-9999999' }],
            });

        expect(res.status).toBe(404);
        expect(res.body.message).toContain('not found');
    });

    // 7. QR lookup alone does not modify inventory
    it('7. QR lookup alone does not modify inventory status or location', async () => {
        const statusBefore = (await request(app.getHttpServer())
            .get(`/api/inventory/scan/${storeItemCode2}`)
            .set('Authorization', `Bearer ${salesToken}`)).body.status;

        expect(statusBefore).toBe(InventoryItemStatus.AVAILABLE);

        // Multiple scans
        await request(app.getHttpServer())
            .get(`/api/inventory/scan/${storeItemCode2}`)
            .set('Authorization', `Bearer ${salesToken}`);
        await request(app.getHttpServer())
            .get(`/api/inventory/scan/${storeItemCode2}`)
            .set('Authorization', `Bearer ${ownerToken}`);

        const statusAfter = (await request(app.getHttpServer())
            .get(`/api/inventory/scan/${storeItemCode2}`)
            .set('Authorization', `Bearer ${salesToken}`)).body.status;

        expect(statusAfter).toBe(InventoryItemStatus.AVAILABLE);
    });

    // 8. Concurrent attempts to sell the same item result in exactly one successful sale
    it('8. Concurrent attempts to sell the same item result in exactly one successful sale', async () => {
        // Two concurrent checkout attempts targeting concurrentItemCode
        const [req1, req2] = await Promise.all([
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    customerName: 'Concurrent Customer Alpha',
                    customerPhone: '+91 99999 00001',
                    items: [{ itemId: concurrentItemCode }],
                }),
            request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    customerName: 'Concurrent Customer Beta',
                    customerPhone: '+91 99999 00002',
                    items: [{ itemId: concurrentItemCode }],
                }),
        ]);

        const statuses = [req1.status, req2.status];
        // Exactly one should succeed with 201, and the other must be rejected with 400
        expect(statuses).toContain(201);
        expect(statuses).toContain(400);

        const successRes = req1.status === 201 ? req1 : req2;
        const failedRes = req1.status === 400 ? req1 : req2;

        expect(successRes.body.saleNumber).toBeDefined();
        expect(failedRes.body.message).toMatch(/(already been SOLD|already recorded in sale)/i);
    });

    // 9. If one item in a multi-item sale is invalid, no partial sale is committed
    it('9. If one item in a multi-item sale is invalid, no partial sale is committed', async () => {
        // storeItemCode2 is AVAILABLE at STORE
        // godownItemCode is in GODOWN (invalid)
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Partial Test Buyer',
                customerPhone: '+91 98765 00009',
                items: [
                    { itemId: storeItemCode2 },
                    { itemId: godownItemCode }, // fails validation
                ],
            });

        expect(res.status).toBe(400);

        // Verify storeItemCode2 was ROLLED BACK and remains AVAILABLE!
        const recheck = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${storeItemCode2}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(recheck.body.status).toBe(InventoryItemStatus.AVAILABLE);
    });

    // 10. Correct historical purchase-cost snapshot
    // 11. Correct gross-profit calculation
    it('10 & 11. Correct historical purchase-cost snapshot and gross-profit calculation for OWNER', async () => {
        // Sell storeItemCode2 (purchase cost: 400.00) for salePrice: 1000.00
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                customerName: 'Profit Verification Customer',
                customerPhone: '+91 98765 00010',
                items: [{ itemId: storeItemCode2, salePrice: 1000.00 }],
            });

        expect(res.status).toBe(201);
        const sale = res.body;

        // Financial snapshots
        expect(sale.totalAmount).toBe('1000.00');
        expect(sale.totalCost).toBe('400.00');
        expect(sale.grossProfit).toBe('600.00'); // 1000 - 400 = 600

        const item = sale.items[0];
        expect(item.salePrice).toBe('1000.00');
        expect(item.purchaseCostSnapshot).toBe('400.00');
        expect(item.grossProfitSnapshot).toBe('600.00');
    });

    // 12. SALES_PERSON cannot access confidential cost or profit data
    it('12. SALES_PERSON cannot access confidential cost or profit data across sales endpoints', async () => {
        // Sell storeItemCode3 as SALES_PERSON
        const createRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Confidentiality Test Buyer',
                customerPhone: '+91 98765 00012',
                items: [{ itemId: storeItemCode3 }],
            });

        expect(createRes.status).toBe(201);
        const createdSale = createRes.body;

        // Masked on creation response
        expect(createdSale.totalCost).toBeUndefined();
        expect(createdSale.grossProfit).toBeUndefined();
        expect(createdSale.items[0].purchaseCostSnapshot).toBeUndefined();
        expect(createdSale.items[0].grossProfitSnapshot).toBeUndefined();

        // Masked on GET /api/sales/:id
        const getRes = await request(app.getHttpServer())
            .get(`/api/sales/${createdSale.id}`)
            .set('Authorization', `Bearer ${salesToken}`);

        expect(getRes.status).toBe(200);
        expect(getRes.body.totalCost).toBeUndefined();
        expect(getRes.body.grossProfit).toBeUndefined();
        expect(getRes.body.items[0].purchaseCostSnapshot).toBeUndefined();
        expect(getRes.body.items[0].grossProfitSnapshot).toBeUndefined();

        // Masked on GET /api/sales list
        const listRes = await request(app.getHttpServer())
            .get('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`);

        expect(listRes.status).toBe(200);
        listRes.body.sales.forEach((s: any) => {
            expect(s.totalCost).toBeUndefined();
            expect(s.grossProfit).toBeUndefined();
            s.items?.forEach((si: any) => {
                expect(si.purchaseCostSnapshot).toBeUndefined();
                expect(si.grossProfitSnapshot).toBeUndefined();
            });
        });
    });

    // 13. Sale records identify the correct salesperson and timestamp
    it('13. Sale records identify the correct salesperson and timestamp', async () => {
        const listRes = await request(app.getHttpServer())
            .get('/api/sales')
            .set('Authorization', `Bearer ${ownerToken}`);

        expect(listRes.status).toBe(200);
        expect(listRes.body.sales.length).toBeGreaterThan(0);

        const latestSale = listRes.body.sales[0];
        expect(latestSale.soldByUser).toBeDefined();
        expect(latestSale.soldByUser.id).toBeDefined();
        expect(latestSale.soldByUser.email).toBeDefined();
        expect(latestSale.soldByUser.fullName).toBeDefined();
        expect(latestSale.soldByUser.passwordHash).toBeUndefined(); // Never expose password hash!
        expect(latestSale.soldAt).toBeDefined();

        // Timestamp is recent (within last 5 minutes)
        const soldAtTime = new Date(latestSale.soldAt).getTime();
        const now = Date.now();
        expect(now - soldAtTime).toBeLessThan(300000);
    });

    // 14. Sales history authorization: SALES_PERSON can only view their own sales, OWNER can view all
    it('14. Sales history authorization: SALES_PERSON can only view own sales, blocked from other sales (403)', async () => {
        // Step A: Salesperson 1 creates a sale
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 2,
                unitPurchaseCost: 400.00,
                unitSellingPrice: 999.00,
            });

        const itemForSales1 = rcvRes.body.items[0];
        const itemForSales2 = rcvRes.body.items[1];

        const sale1Res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Customer of Salesperson 1',
                customerPhone: '+91 91111 11111',
                items: [{ itemId: itemForSales1.itemCode }],
            });
        expect(sale1Res.status).toBe(201);
        const sale1 = sale1Res.body;

        // Step B: Salesperson 2 creates their own sale
        const sale2Res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken2}`)
            .send({
                customerName: 'Customer of Salesperson 2',
                customerPhone: '+91 92222 22222',
                items: [{ itemId: itemForSales2.itemCode }],
            });
        expect(sale2Res.status).toBe(201);
        const sale2 = sale2Res.body;

        // Step C: OWNER can view BOTH sales
        const ownerGet1 = await request(app.getHttpServer())
            .get(`/api/sales/${sale1.id}`)
            .set('Authorization', `Bearer ${ownerToken}`);
        expect(ownerGet1.status).toBe(200);

        const ownerGet2 = await request(app.getHttpServer())
            .get(`/api/sales/${sale2.saleNumber}`)
            .set('Authorization', `Bearer ${ownerToken}`);
        expect(ownerGet2.status).toBe(200);

        // Step D: Salesperson 1 can view their own sale
        const sales1GetOwn = await request(app.getHttpServer())
            .get(`/api/sales/${sale1.id}`)
            .set('Authorization', `Bearer ${salesToken}`);
        expect(sales1GetOwn.status).toBe(200);
        expect(sales1GetOwn.body.saleNumber).toBe(sale1.saleNumber);

        // Step E: Salesperson 2 is BLOCKED from viewing Salesperson 1's sale by UUID (403 Forbidden)
        const sales2GetSale1ByUuid = await request(app.getHttpServer())
            .get(`/api/sales/${sale1.id}`)
            .set('Authorization', `Bearer ${salesToken2}`);
        expect(sales2GetSale1ByUuid.status).toBe(403);
        expect(sales2GetSale1ByUuid.body.message).toContain('Access denied');

        // Step F: Salesperson 2 is BLOCKED from viewing Salesperson 1's sale by saleNumber (403 Forbidden)
        const sales2GetSale1ByNum = await request(app.getHttpServer())
            .get(`/api/sales/${sale1.saleNumber}`)
            .set('Authorization', `Bearer ${salesToken2}`);
        expect(sales2GetSale1ByNum.status).toBe(403);
        expect(sales2GetSale1ByNum.body.message).toContain('Access denied');

        // Step G: GET /api/sales for Salesperson 2 only lists their own sales, NOT Salesperson 1's sale
        const sales2List = await request(app.getHttpServer())
            .get('/api/sales')
            .set('Authorization', `Bearer ${salesToken2}`);
        expect(sales2List.status).toBe(200);
        const sales2FoundSale1 = sales2List.body.sales.find((s: any) => s.id === sale1.id);
        expect(sales2FoundSale1).toBeUndefined();

        const sales2FoundSale2 = sales2List.body.sales.find((s: any) => s.id === sale2.id);
        expect(sales2FoundSale2).toBeDefined();
    });

    // 15. Server-side sale-price validation
    it('15. Server-side sale-price validation rejects negative or invalid decimal prices (400 Bad Request)', async () => {
        // Receive item for price validation
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 1,
                unitPurchaseCost: 400.00,
                unitSellingPrice: 999.00,
            });
        const testItem = rcvRes.body.items[0];

        // Attempt A: Negative price
        const negRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Negative Price Buyer',
                customerPhone: '+91 93333 33333',
                items: [{ itemId: testItem.itemCode, salePrice: -50.00 }],
            });
        expect(negRes.status).toBe(400);

        // Attempt B: More than 2 decimal places (e.g. 99.999)
        const decRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${salesToken}`)
            .send({
                customerName: 'Invalid Decimal Buyer',
                customerPhone: '+91 93333 33333',
                items: [{ itemId: testItem.itemCode, salePrice: 99.999 }],
            });
        expect(decRes.status).toBe(400);
    });

    // 16. Financial snapshot immutability
    it('16. Financial snapshots remain immutable even if product master details or prices change', async () => {
        // Step A: Receive an item with purchase cost 350.00, default price 850.00
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 1,
                unitPurchaseCost: 350.00,
                unitSellingPrice: 850.00,
            });
        const itemToSell = rcvRes.body.items[0];

        // Step B: Record sale as OWNER (salePrice: 850.00)
        const saleRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                customerName: 'Immutability Test Customer',
                customerPhone: '+91 94444 44444',
                items: [{ itemId: itemToSell.itemCode, salePrice: 850.00 }],
            });
        expect(saleRes.status).toBe(201);
        const saleId = saleRes.body.id;
        expect(saleRes.body.totalAmount).toBe('850.00');
        expect(saleRes.body.totalCost).toBe('350.00');
        expect(saleRes.body.grossProfit).toBe('500.00');

        // Step C: Modify the Product master price from 999.00 to 2500.00
        const updateProdRes = await request(app.getHttpServer())
            .patch(`/api/products/${productId}`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ defaultSellingPrice: 2500.00, name: 'Renamed Cotton Oxford Shirt' });
        expect(updateProdRes.status).toBe(200);
        expect(updateProdRes.body.defaultSellingPrice).toBe('2500.00');

        // Step D: Fetch the historical sale record again
        const recheckSale = await request(app.getHttpServer())
            .get(`/api/sales/${saleId}`)
            .set('Authorization', `Bearer ${ownerToken}`);
        expect(recheckSale.status).toBe(200);

        // Historical figures MUST remain unchanged!
        expect(recheckSale.body.totalAmount).toBe('850.00');
        expect(recheckSale.body.totalCost).toBe('350.00');
        expect(recheckSale.body.grossProfit).toBe('500.00');
        expect(recheckSale.body.items[0].salePrice).toBe('850.00');
        expect(recheckSale.body.items[0].purchaseCostSnapshot).toBe('350.00');
        expect(recheckSale.body.items[0].grossProfitSnapshot).toBe('500.00');
    });
});
