import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { UserRole, LocationType, DiscountType, DateRangePreset } from '../src/common/enums.js';

describe('Stage 7: Dashboard & Analytics E2E', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;

    const ownerEmail = 'stage7.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;
    let ownerUser: any;

    const salesEmail = 'stage7.sales@clothingstore.com';
    const salesPassword = 'SalesPassword123!';
    let salesToken: string;
    let salesUser: any;

    let storeLocationId: string;
    let category1Id: string;
    let category1Name: string;
    let category2Id: string;
    let category2Name: string;
    let product1Id: string;
    let product2Id: string;

    const receiveItemAtStore = async (productId: string, cost: number, price: number): Promise<string> => {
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

        // 1. Users setup
        ownerUser = await usersService.findByEmail(ownerEmail);
        if (!ownerUser) {
            ownerUser = await usersService.create({
                email: ownerEmail,
                password: ownerPassword,
                fullName: 'Stage 7 Store Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        salesUser = await usersService.findByEmail(salesEmail);
        if (!salesUser) {
            salesUser = await usersService.create({
                email: salesEmail,
                password: salesPassword,
                fullName: 'Stage 7 Sales Associate',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        // 2. Auth tokens
        const ownerLogin = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        ownerToken = ownerLogin.body.accessToken;

        const salesLogin = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: salesEmail, password: salesPassword });
        salesToken = salesLogin.body.accessToken;

        // 3. Store location
        const locationsRes = await request(app.getHttpServer())
            .get('/api/locations')
            .set('Authorization', `Bearer ${ownerToken}`);
        const storeLoc = locationsRes.body.find((l: any) => l.type === LocationType.STORE);
        storeLocationId = storeLoc.id;

        // 4. Categories setup
        category1Name = `Ethnic Wear ${Date.now()}`;
        const cat1Res = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ name: category1Name, description: 'Traditional & Ethnic Wear' });
        category1Id = cat1Res.body.id;

        category2Name = `Western Denim ${Date.now()}`;
        const cat2Res = await request(app.getHttpServer())
            .post('/api/categories')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ name: category2Name, description: 'Western Denim & Outerwear' });
        category2Id = cat2Res.body.id;

        // 5. Products setup
        const prod1Res = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku: `SKU-ETHNIC-${Date.now()}`,
                name: 'Silk Kurta',
                categoryId: category1Id,
                size: 'M',
                color: 'Gold',
                defaultSellingPrice: 1000.0,
            });
        product1Id = prod1Res.body.id;

        const prod2Res = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku: `SKU-DENIM-${Date.now()}`,
                name: 'Slim Denim Jacket',
                categoryId: category2Id,
                size: 'L',
                color: 'Navy',
                defaultSellingPrice: 2000.0,
            });
        product2Id = prod2Res.body.id;
    });

    afterAll(async () => {
        if (app) {
            await app.close();
        }
    });

    describe('1. Role Authorization & Endpoint Access Control', () => {
        it('should return 401 Unauthorized when requesting analytics without token', async () => {
            await request(app.getHttpServer())
                .get('/api/analytics/overview')
                .expect(401);
            await request(app.getHttpServer())
                .get('/api/analytics/sales-trend')
                .expect(401);
            await request(app.getHttpServer())
                .get('/api/analytics/category-performance')
                .expect(401);
            await request(app.getHttpServer())
                .get('/api/analytics/salesperson-performance')
                .expect(401);
        });

        it('should return 403 Forbidden for SALES_PERSON on all analytics endpoints', async () => {
            const r1 = await request(app.getHttpServer())
                .get('/api/analytics/overview')
                .set('Authorization', `Bearer ${salesToken}`);
            expect(r1.status).toBe(403);

            const r2 = await request(app.getHttpServer())
                .get('/api/analytics/sales-trend')
                .set('Authorization', `Bearer ${salesToken}`);
            expect(r2.status).toBe(403);

            const r3 = await request(app.getHttpServer())
                .get('/api/analytics/category-performance')
                .set('Authorization', `Bearer ${salesToken}`);
            expect(r3.status).toBe(403);

            const r4 = await request(app.getHttpServer())
                .get('/api/analytics/salesperson-performance')
                .set('Authorization', `Bearer ${salesToken}`);
            expect(r4.status).toBe(403);
        });

        it('should allow OWNER to access all analytics endpoints', async () => {
            const r1 = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(r1.status).toBe(200);
            expect(r1.body).toHaveProperty('summary');
            expect(r1.body).toHaveProperty('dateRange');

            const r2 = await request(app.getHttpServer())
                .get('/api/analytics/sales-trend?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(r2.status).toBe(200);
            expect(r2.body).toHaveProperty('trends');

            const r3 = await request(app.getHttpServer())
                .get('/api/analytics/category-performance?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(r3.status).toBe(200);
            expect(r3.body).toHaveProperty('categories');

            const r4 = await request(app.getHttpServer())
                .get('/api/analytics/salesperson-performance?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(r4.status).toBe(200);
            expect(r4.body).toHaveProperty('salespeople');
        });
    });

    describe('2. Query Validation & Date-Range Handling', () => {
        it('should reject invalid date range preset with 400 Bad Request', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=INVALID_RANGE')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(res.status).toBe(400);
        });

        it('should reject CUSTOM date range if missing dates with 400 Bad Request', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=CUSTOM&startDate=2026-11-01')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(res.status).toBe(400);
        });

        it('should reject CUSTOM date range if startDate > endDate with 400 Bad Request', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=CUSTOM&startDate=2026-11-20&endDate=2026-11-10')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(res.status).toBe(400);
        });

        it('should reject non-existent calendar date (e.g., 2026-02-31) with 400 Bad Request', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=CUSTOM&startDate=2026-02-31&endDate=2026-03-05')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(res.status).toBe(400);
            expect(res.body.message).toContain('Date does not exist in calendar');
        });

        it('should return valid zero-value metrics on an empty historical date range', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=CUSTOM&startDate=2010-01-01&endDate=2010-01-02')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(res.status).toBe(200);
            expect(res.body.summary).toEqual({
                revenue: '0.00',
                grossProfit: '0.00',
                grossMargin: 0,
                unitsSold: 0,
                salesCount: 0,
                averageSaleValue: '0.00',
            });

            const catRes = await request(app.getHttpServer())
                .get('/api/analytics/category-performance?range=CUSTOM&startDate=2010-01-01&endDate=2010-01-02')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(catRes.status).toBe(200);
            expect(catRes.body.categories).toEqual([]);

            const spRes = await request(app.getHttpServer())
                .get('/api/analytics/salesperson-performance?range=CUSTOM&startDate=2010-01-01&endDate=2010-01-02')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(spRes.status).toBe(200);
            expect(spRes.body.salespeople).toEqual([]);

            const trendRes = await request(app.getHttpServer())
                .get('/api/analytics/sales-trend?range=CUSTOM&startDate=2010-01-01&endDate=2010-01-02')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(trendRes.status).toBe(200);
            expect(trendRes.body.trends).toEqual([]);
        });
    });

    describe('3. Financial Aggregation, Discount Handling, and Metrics Integrity', () => {
        let initialOverview: any;

        it('should establish baseline metrics for TODAY', async () => {
            const res = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(res.status).toBe(200);
            initialOverview = res.body.summary;
        });

        it('should record two transactions and accurately reflect revenue, gross profit, and margin', async () => {
            // Receive Item 1: cost 400, sellingPrice 1000
            const itemCode1 = await receiveItemAtStore(product1Id, 400, 1000);
            // Receive Item 2: cost 1200, sellingPrice 2000
            const itemCode2 = await receiveItemAtStore(product2Id, 1200, 2000);

            // Sale 1: OWNER sells item 1 with 10% discount -> payable = 900, gross profit = 500
            const sale1Res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({
                    items: [{ itemId: itemCode1 }],
                    customerName: 'Aarav Sharma',
                    customerPhone: '9876543210',
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 10,
                });
            expect(sale1Res.status).toBe(201);
            expect(Number(sale1Res.body.totalAmount)).toBe(900);

            // Sale 2: SALES_PERSON sells item 2 with no discount -> payable = 2000, gross profit = 800
            const sale2Res = await request(app.getHttpServer())
                .post('/api/sales')
                .set('Authorization', `Bearer ${salesToken}`)
                .send({
                    items: [{ itemId: itemCode2 }],
                    customerName: 'Priya Patel',
                    customerPhone: '9876543211',
                });
            expect(sale2Res.status).toBe(201);
            expect(Number(sale2Res.body.totalAmount)).toBe(2000);

            // Query overview for TODAY
            const overviewRes = await request(app.getHttpServer())
                .get('/api/analytics/overview?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(overviewRes.status).toBe(200);

            const summary = overviewRes.body.summary;
            const prevRev = Number(initialOverview.revenue);
            const prevGp = Number(initialOverview.grossProfit);
            const prevUnits = initialOverview.unitsSold;
            const prevSales = initialOverview.salesCount;

            const expectedRevDelta = 2900.0; // 900 + 2000 (after discount!)
            const expectedGpDelta = 1300.0; // 500 + 800

            expect(Number(summary.revenue)).toBeCloseTo(prevRev + expectedRevDelta, 2);
            expect(Number(summary.grossProfit)).toBeCloseTo(prevGp + expectedGpDelta, 2);
            expect(summary.unitsSold).toBe(prevUnits + 2);
            expect(summary.salesCount).toBe(prevSales + 2);

            // Verify gross margin calculation: (grossProfit / revenue) * 100
            const expectedMargin = Number(((Number(summary.grossProfit) / Number(summary.revenue)) * 100).toFixed(2));
            expect(summary.grossMargin).toBeCloseTo(expectedMargin, 1);

            // Verify average sale value: revenue / salesCount
            const expectedAvg = (Number(summary.revenue) / summary.salesCount).toFixed(2);
            expect(summary.averageSaleValue).toBe(expectedAvg);
        });

        it('should verify category performance and historical snapshot immutability', async () => {
            // Category performance for TODAY
            const catRes = await request(app.getHttpServer())
                .get('/api/analytics/category-performance?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(catRes.status).toBe(200);

            const categories = catRes.body.categories;
            const cat1 = categories.find((c: any) => c.categoryName === category1Name);
            const cat2 = categories.find((c: any) => c.categoryName === category2Name);

            expect(cat1).toBeDefined();
            expect(cat2).toBeDefined();

            // Product 1 sale was 900 net revenue after discount, 500 gross profit
            expect(Number(cat1.revenue)).toBe(900.0);
            expect(Number(cat1.grossProfit)).toBe(500.0);
            expect(cat1.unitsSold).toBe(1);

            // Product 2 sale was 2000 net revenue, 800 gross profit
            expect(Number(cat2.revenue)).toBe(2000.0);
            expect(Number(cat2.grossProfit)).toBe(800.0);
            expect(cat2.unitsSold).toBe(1);

            // Now: Modify Product 1 to a completely different category
            const newCatRes = await request(app.getHttpServer())
                .post('/api/categories')
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ name: `Reassigned Cat ${Date.now()}` });
            expect(newCatRes.status).toBe(201);

            await request(app.getHttpServer())
                .patch(`/api/products/${product1Id}`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ categoryId: newCatRes.body.id });

            // Re-fetch category performance for past sales:
            // Crucial Test: Historical sale item category MUST STILL be category1Name!
            const catResAfterUpdate = await request(app.getHttpServer())
                .get('/api/analytics/category-performance?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(catResAfterUpdate.status).toBe(200);

            const preservedCat = catResAfterUpdate.body.categories.find(
                (c: any) => c.categoryName === category1Name,
            );
            expect(preservedCat).toBeDefined();
            expect(Number(preservedCat.revenue)).toBe(900.0);
        });

        it('should verify salesperson performance attributes transactions to respective users correctly', async () => {
            const spRes = await request(app.getHttpServer())
                .get('/api/analytics/salesperson-performance?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(spRes.status).toBe(200);

            const salespeople = spRes.body.salespeople;
            const ownerStats = salespeople.find((s: any) => s.userId === ownerUser.id);
            const salesStats = salespeople.find((s: any) => s.userId === salesUser.id);

            expect(ownerStats).toBeDefined();
            expect(salesStats).toBeDefined();

            // Salesperson sold 1 unit for 2000 revenue and 800 gross profit
            expect(salesStats.salesCount).toBeGreaterThanOrEqual(1);
            expect(salesStats.unitsSold).toBeGreaterThanOrEqual(1);
            expect(Number(salesStats.revenue)).toBeGreaterThanOrEqual(2000.0);
            expect(Number(salesStats.grossProfit)).toBeGreaterThanOrEqual(800.0);

            // Owner sold 1 unit for 900 net revenue and 500 gross profit
            expect(ownerStats.salesCount).toBeGreaterThanOrEqual(1);
            expect(ownerStats.unitsSold).toBeGreaterThanOrEqual(1);
            expect(Number(ownerStats.revenue)).toBeGreaterThanOrEqual(900.0);
            expect(Number(ownerStats.grossProfit)).toBeGreaterThanOrEqual(500.0);
        });

        it('should verify daily sales trend grouping', async () => {
            const trendRes = await request(app.getHttpServer())
                .get('/api/analytics/sales-trend?range=TODAY')
                .set('Authorization', `Bearer ${ownerToken}`);
            expect(trendRes.status).toBe(200);

            const trends = trendRes.body.trends;
            expect(trends.length).toBeGreaterThanOrEqual(1);
            const todayTrend = trends[0];
            expect(todayTrend).toHaveProperty('date');
            expect(Number(todayTrend.revenue)).toBeGreaterThanOrEqual(2900.0);
            expect(todayTrend.unitsSold).toBeGreaterThanOrEqual(2);
            expect(todayTrend.salesCount).toBeGreaterThanOrEqual(2);
        });

        it('should verify mathematical reconciliation across overview, categories, salespeople, and trends', async () => {
            const [ovRes, catRes, spRes, trRes] = await Promise.all([
                request(app.getHttpServer()).get('/api/analytics/overview?range=TODAY').set('Authorization', `Bearer ${ownerToken}`),
                request(app.getHttpServer()).get('/api/analytics/category-performance?range=TODAY').set('Authorization', `Bearer ${ownerToken}`),
                request(app.getHttpServer()).get('/api/analytics/salesperson-performance?range=TODAY').set('Authorization', `Bearer ${ownerToken}`),
                request(app.getHttpServer()).get('/api/analytics/sales-trend?range=TODAY').set('Authorization', `Bearer ${ownerToken}`),
            ]);

            expect(ovRes.status).toBe(200);
            expect(catRes.status).toBe(200);
            expect(spRes.status).toBe(200);
            expect(trRes.status).toBe(200);

            const ov = ovRes.body.summary;
            const ovRevenue = Number(ov.revenue);
            const ovGrossProfit = Number(ov.grossProfit);
            const ovUnitsSold = ov.unitsSold;
            const ovSalesCount = ov.salesCount;

            // 1. Category reconciliation
            const catRevenueSum = catRes.body.categories.reduce((s: number, c: any) => s + Number(c.revenue), 0);
            const catGrossProfitSum = catRes.body.categories.reduce((s: number, c: any) => s + Number(c.grossProfit), 0);
            const catUnitsSum = catRes.body.categories.reduce((s: number, c: any) => s + c.unitsSold, 0);

            expect(catRevenueSum).toBeCloseTo(ovRevenue, 2);
            expect(catGrossProfitSum).toBeCloseTo(ovGrossProfit, 2);
            expect(catUnitsSum).toBe(ovUnitsSold);

            // 2. Salesperson reconciliation
            const spRevenueSum = spRes.body.salespeople.reduce((s: number, p: any) => s + Number(p.revenue), 0);
            const spGrossProfitSum = spRes.body.salespeople.reduce((s: number, p: any) => s + Number(p.grossProfit), 0);
            const spUnitsSum = spRes.body.salespeople.reduce((s: number, p: any) => s + p.unitsSold, 0);
            const spSalesSum = spRes.body.salespeople.reduce((s: number, p: any) => s + p.salesCount, 0);

            expect(spRevenueSum).toBeCloseTo(ovRevenue, 2);
            expect(spGrossProfitSum).toBeCloseTo(ovGrossProfit, 2);
            expect(spUnitsSum).toBe(ovUnitsSold);
            expect(spSalesSum).toBe(ovSalesCount);

            // 3. Trend reconciliation
            const trRevenueSum = trRes.body.trends.reduce((s: number, t: any) => s + Number(t.revenue), 0);
            const trGrossProfitSum = trRes.body.trends.reduce((s: number, t: any) => s + Number(t.grossProfit), 0);
            const trUnitsSum = trRes.body.trends.reduce((s: number, t: any) => s + t.unitsSold, 0);
            const trSalesSum = trRes.body.trends.reduce((s: number, t: any) => s + t.salesCount, 0);

            expect(trRevenueSum).toBeCloseTo(ovRevenue, 2);
            expect(trGrossProfitSum).toBeCloseTo(ovGrossProfit, 2);
            expect(trUnitsSum).toBe(ovUnitsSold);
            expect(trSalesSum).toBe(ovSalesCount);
        });
    });
});
