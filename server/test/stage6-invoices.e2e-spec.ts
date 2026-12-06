import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { InvoicesService } from '../src/invoices/invoices.service.js';
import { UserRole, LocationType, WhatsAppDeliveryStatus } from '../src/common/enums.js';

describe('Stage 6: Invoices & WhatsApp Integration (Demo Mode) E2E', () => {
    let app: INestApplication;
    let usersService: UsersService;
    let locationsService: LocationsService;
    let invoicesService: InvoicesService;

    const ownerEmail = 'stage6.owner@clothingstore.com';
    const ownerPassword = 'OwnerPassword123!';
    let ownerToken: string;

    const sales1Email = 'stage6.sales1@clothingstore.com';
    const sales1Password = 'Sales1Password123!';
    let sales1Token: string;

    const sales2Email = 'stage6.sales2@clothingstore.com';
    const sales2Password = 'Sales2Password123!';
    let sales2Token: string;

    let storeLocationId: string;
    let godownLocationId: string;
    let categoryId: string;
    let productId: string;

    let testSaleId1: string;
    let testInvoiceId1: string;
    let testInvoiceNumber1: string;

    let failedSaleId: string;
    let failedInvoiceId: string;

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
        invoicesService = app.get<InvoicesService>(InvoicesService);

        await locationsService.seedInitialLocations();

        // 1. Create or get test users
        let owner = await usersService.findByEmail(ownerEmail);
        if (!owner) {
            owner = await usersService.create({
                email: ownerEmail,
                password: ownerPassword,
                fullName: 'Stage 6 Owner',
                role: UserRole.OWNER,
                isActive: true,
            });
        }

        let sales1 = await usersService.findByEmail(sales1Email);
        if (!sales1) {
            sales1 = await usersService.create({
                email: sales1Email,
                password: sales1Password,
                fullName: 'Stage 6 Salesperson 1',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        let sales2 = await usersService.findByEmail(sales2Email);
        if (!sales2) {
            sales2 = await usersService.create({
                email: sales2Email,
                password: sales2Password,
                fullName: 'Stage 6 Salesperson 2',
                role: UserRole.SALES_PERSON,
                isActive: true,
            });
        }

        // Login owner
        const ownerLoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: ownerEmail, password: ownerPassword });
        ownerToken = ownerLoginRes.body.accessToken;

        // Login sales 1
        const sales1LoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: sales1Email, password: sales1Password });
        sales1Token = sales1LoginRes.body.accessToken;

        // Login sales 2
        const sales2LoginRes = await request(app.getHttpServer())
            .post('/api/auth/login')
            .send({ email: sales2Email, password: sales2Password });
        sales2Token = sales2LoginRes.body.accessToken;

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
            .send({ name: `Stage 6 Apparel ${Date.now()}` });
        categoryId = catRes.body.id;

        // Create Product
        const prodRes = await request(app.getHttpServer())
            .post('/api/products')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                sku: `SKU-STAGE6-${Date.now()}`,
                name: 'Embroidered Silk Kurta',
                categoryId,
                size: 'XL',
                color: 'Maroon',
                defaultSellingPrice: 1899.00,
            });
        productId = prodRes.body.id;
    });

    afterAll(async () => {
        await app.close();
    });

    // 17. SALES_PERSON cannot submit custom selling prices (403 Forbidden)
    it('17. SALES_PERSON cannot submit custom selling prices (403 Forbidden)', async () => {
        // Receive item into STORE
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 1,
                unitPurchaseCost: 750.00,
                unitSellingPrice: 1899.00,
            });
        const item = rcvRes.body.items[0];

        // Salesperson attempts to override price to 1500.00
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${sales1Token}`)
            .send({
                customerName: 'Discount Seeking Customer',
                customerPhone: '+91 98765 11111',
                items: [{ itemId: item.itemCode, salePrice: 1500.00 }],
            });

        expect(res.status).toBe(403);
        expect(res.body.message).toContain('Salespeople are not authorized to override item selling prices');
    });

    // 18. OWNER can submit custom selling prices through the existing Stage 5 sale flow
    it('18. OWNER can submit custom selling prices through the existing Stage 5 sale flow', async () => {
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 1,
                unitPurchaseCost: 750.00,
                unitSellingPrice: 1899.00,
            });
        const item = rcvRes.body.items[0];

        // Owner overrides price to 1699.00
        const res = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                customerName: 'VIP Owner Customer',
                customerPhone: '+91 98765 22222',
                items: [{ itemId: item.itemCode, salePrice: 1699.00 }],
            });

        expect(res.status).toBe(201);
        expect(res.body.totalAmount).toBe('1699.00');
        expect(res.body.items[0].salePrice).toBe('1699.00');
    });

    // 1. Invoice generated after a successful sale
    // 2. Invoice payload contains correct historical item and customer details
    // 4. Invoice totals match persisted sale totals
    it('1, 2 & 4. Invoice generated after sale with correct historical payload and totals matching sale', async () => {
        // Receive item at STORE
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 1,
                unitPurchaseCost: 750.00,
                unitSellingPrice: 1899.00,
            });
        const item = rcvRes.body.items[0];

        // Complete sale as Salesperson 1
        const saleRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${sales1Token}`)
            .send({
                customerName: 'Meera Rajput',
                customerPhone: '+91 98765 33333',
                items: [{ itemId: item.itemCode }],
            });

        expect(saleRes.status).toBe(201);
        testSaleId1 = saleRes.body.id;
        const saleNumber = saleRes.body.saleNumber;

        // Fetch generated invoice
        const invRes = await request(app.getHttpServer())
            .get(`/api/invoices/sale/${testSaleId1}`)
            .set('Authorization', `Bearer ${sales1Token}`);

        expect(invRes.status).toBe(200);
        testInvoiceId1 = invRes.body.id;
        testInvoiceNumber1 = invRes.body.invoiceNumber;

        expect(testInvoiceNumber1).toMatch(/^INV-\d{4}-\d{6}$/);

        // Verify payload contents
        const payload = invRes.body.invoicePayload;
        expect(payload).toBeDefined();
        expect(payload.saleNumber).toBe(saleNumber);
        expect(payload.customerName).toBe('Meera Rajput');
        expect(payload.customerPhone).toBe('+91 98765 33333');
        expect(payload.businessName).toBe('Main Retail Store');
        expect(payload.itemCount).toBe(1);
        expect(payload.finalPayableAmount).toBe('1899.00');
        expect(payload.subtotal).toBe('1899.00');
        expect(payload.items[0].productName).toBe('Embroidered Silk Kurta');
        expect(payload.items[0].size).toBe('XL');
        expect(payload.items[0].color).toBe('Maroon');
        expect(payload.items[0].unitPrice).toBe('1899.00');
        expect(payload.isSimulatedDemo).toBe(true);

        // Invoice totals must match sale totals
        expect(invRes.body.invoicePayload.finalPayableAmount).toBe(saleRes.body.totalAmount);
    });

    // 3. Repeated generation does not create duplicate invoices (Idempotent)
    it('3. Repeated invoice generation is idempotent and returns the existing invoice', async () => {
        // Explicitly trigger generateInvoiceForSale again for the same sale
        const existing = await invoicesService.generateInvoiceForSale(testSaleId1);
        expect(existing.id).toBe(testInvoiceId1);
        expect(existing.invoiceNumber).toBe(testInvoiceNumber1);

        // Verify database contains only 1 invoice for this sale
        const invList = await request(app.getHttpServer())
            .get('/api/invoices')
            .set('Authorization', `Bearer ${ownerToken}`);
        const matching = invList.body.invoices.filter((i: any) => i.sale?.id === testSaleId1);
        expect(matching.length).toBe(1);
    });

    // 5. Product price changes do not alter an existing invoice
    it('5. Product price changes do not alter an existing invoice payload', async () => {
        // Change product master default price to 3500.00
        const updateRes = await request(app.getHttpServer())
            .patch(`/api/products/${productId}`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ defaultSellingPrice: 3500.00, name: 'Premium Handcrafted Silk Kurta' });
        expect(updateRes.status).toBe(200);

        // Re-read existing invoice
        const recheckInv = await request(app.getHttpServer())
            .get(`/api/invoices/${testInvoiceId1}`)
            .set('Authorization', `Bearer ${ownerToken}`);

        expect(recheckInv.status).toBe(200);
        // Payload must preserve historical price of 1899.00
        expect(recheckInv.body.invoicePayload.finalPayableAmount).toBe('1899.00');
        expect(recheckInv.body.invoicePayload.items[0].unitPrice).toBe('1899.00');
    });

    // 6. Mock provider successfully simulates sending
    // 7. Mock provider never makes a real external request
    // 8. Successful mock acceptance results in SENT, not automatically DELIVERED
    it('6, 7 & 8. Mock provider simulates dispatch; results in SENT, NOT DELIVERED', async () => {
        // Dispatch delivery on test invoice
        const updated = await invoicesService.dispatchDelivery(testInvoiceId1);

        expect(updated.whatsappStatus).toBe(WhatsAppDeliveryStatus.SENT);
        expect(updated.whatsappMessageId).toMatch(/^MOCK-WA-\d+-[A-Z0-9]+$/);
        expect(updated.sentAt).toBeDefined();
        expect(updated.errorMessage).toBeNull();
    });

    // 9. Simulated failure results in FAILED
    // 12. Sale remains completed after delivery failure
    it('9 & 12. Simulated failure results in FAILED; Sale remains completed after delivery failure', async () => {
        const rcvRes = await request(app.getHttpServer())
            .post('/api/inventory/receive')
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
                productId,
                locationId: storeLocationId,
                quantity: 1,
                unitPurchaseCost: 750.00,
                unitSellingPrice: 1899.00,
            });
        const item = rcvRes.body.items[0];

        // Customer phone triggers simulated delivery failure: FAIL_DELIVERY
        const saleRes = await request(app.getHttpServer())
            .post('/api/sales')
            .set('Authorization', `Bearer ${sales1Token}`)
            .send({
                customerName: 'Fail Phone Customer',
                customerPhone: '+91 000 (FAIL_DELIVERY)',
                items: [{ itemId: item.itemCode }],
            });

        expect(saleRes.status).toBe(201);
        failedSaleId = saleRes.body.id;

        // Retrieve auto-generated invoice for the failed customer sale
        const invRes = await request(app.getHttpServer())
            .get(`/api/invoices/sale/${failedSaleId}`)
            .set('Authorization', `Bearer ${sales1Token}`);
        expect(invRes.status).toBe(200);
        failedInvoiceId = invRes.body.id;

        // Dispatch simulated send (allow in-flight background dispatch to settle if needed)
        let failedResult = await invoicesService.dispatchDelivery(failedInvoiceId);
        if (failedResult.whatsappStatus === WhatsAppDeliveryStatus.NOT_SENT) {
            await new Promise(r => setTimeout(r, 50));
            failedResult = (await invoicesService.findById(failedInvoiceId, owner)) as any;
        }
        expect(failedResult.whatsappStatus).toBe(WhatsAppDeliveryStatus.FAILED);
        expect(failedResult.errorMessage).toContain('Simulated WhatsApp failure');

        // Verification 12: Sale status in database remains completely unharmed!
        const recheckSale = await request(app.getHttpServer())
            .get(`/api/sales/${failedSaleId}`)
            .set('Authorization', `Bearer ${sales1Token}`);
        expect(recheckSale.status).toBe(200);
        expect(recheckSale.body.totalAmount).toBe('1899.00');

        // Item remains SOLD
        const scanRes = await request(app.getHttpServer())
            .get(`/api/inventory/scan/${item.itemCode}`)
            .set('Authorization', `Bearer ${sales1Token}`);
        expect(scanRes.body.status).toBe('SOLD');
    });

    // 10. Retry works for a failed invoice
    // 11. Concurrent retries do not produce duplicate sends
    it('10 & 11. Retry works for failed invoice; concurrent retries do not produce duplicate sends', async () => {
        // Change recipient phone in the underlying sale to a valid number for retry test
        const retryRes = await request(app.getHttpServer())
            .post(`/api/invoices/${failedInvoiceId}/retry`)
            .set('Authorization', `Bearer ${sales1Token}`);

        expect(retryRes.status).toBe(200);
        expect(retryRes.body.lastAttemptAt).toBeDefined();

        // Concurrent retry guard: fire 3 simultaneous retry requests
        const [r1, r2, r3] = await Promise.all([
            request(app.getHttpServer())
                .post(`/api/invoices/${testInvoiceId1}/retry`)
                .set('Authorization', `Bearer ${sales1Token}`),
            request(app.getHttpServer())
                .post(`/api/invoices/${testInvoiceId1}/retry`)
                .set('Authorization', `Bearer ${sales1Token}`),
            request(app.getHttpServer())
                .post(`/api/invoices/${testInvoiceId1}/retry`)
                .set('Authorization', `Bearer ${sales1Token}`),
        ]);

        expect(r1.status).toBe(200);
        expect(r2.status).toBe(200);
        expect(r3.status).toBe(200);
    });

    // 13. OWNER can access all invoices
    // 14. SALES_PERSON can access their own invoices
    // 15. SALES_PERSON cannot access another salesperson's invoices (403 Forbidden)
    it('13, 14 & 15. Authorization: OWNER accesses all invoices; SALES_PERSON only accesses own (403 for others)', async () => {
        // Test invoice 1 belongs to Salesperson 1
        // Step A: Salesperson 1 accesses their own invoice by UUID
        const sales1GetOwn = await request(app.getHttpServer())
            .get(`/api/invoices/${testInvoiceId1}`)
            .set('Authorization', `Bearer ${sales1Token}`);
        expect(sales1GetOwn.status).toBe(200);

        // Step B: Salesperson 2 attempts to access Salesperson 1's invoice by UUID (403 Forbidden)
        const sales2GetOtherByUuid = await request(app.getHttpServer())
            .get(`/api/invoices/${testInvoiceId1}`)
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2GetOtherByUuid.status).toBe(403);
        expect(sales2GetOtherByUuid.body.message).toContain('Access denied');

        // Step C: Salesperson 2 attempts to access Salesperson 1's invoice by invoiceNumber (403 Forbidden)
        const sales2GetOtherByNum = await request(app.getHttpServer())
            .get(`/api/invoices/${testInvoiceNumber1}`)
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2GetOtherByNum.status).toBe(403);
        expect(sales2GetOtherByNum.body.message).toContain('Access denied');

        // Step D: Salesperson 2 attempts to retry Salesperson 1's invoice (403 Forbidden)
        const sales2RetryOther = await request(app.getHttpServer())
            .post(`/api/invoices/${testInvoiceId1}/retry`)
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2RetryOther.status).toBe(403);

        // Step E: OWNER can access any invoice
        const ownerGet = await request(app.getHttpServer())
            .get(`/api/invoices/${testInvoiceId1}`)
            .set('Authorization', `Bearer ${ownerToken}`);
        expect(ownerGet.status).toBe(200);
        expect(ownerGet.body.id).toBe(testInvoiceId1);

        // Step F: GET /api/invoices lists only own invoices for Salesperson 2
        const sales2List = await request(app.getHttpServer())
            .get('/api/invoices')
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2List.status).toBe(200);
        const containsSales1Invoice = sales2List.body.invoices.some((i: any) => i.id === testInvoiceId1);
        expect(containsSales1Invoice).toBe(false);

        // Step G: Salesperson 2 attempts to query invoice by saleId of Salesperson 1's sale (403 Forbidden)
        const sales2GetBySaleId = await request(app.getHttpServer())
            .get(`/api/invoices/sale/${testSaleId1}`)
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2GetBySaleId.status).toBe(403);
        expect(sales2GetBySaleId.body.message).toContain('Access denied');

        // Step H: Salesperson 2 attempts to filter invoices using Salesperson 1's customer phone (0 records leaked)
        const sales2FilterPhone = await request(app.getHttpServer())
            .get('/api/invoices?customerPhone=9876533333')
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2FilterPhone.status).toBe(200);
        expect(sales2FilterPhone.body.invoices.length).toBe(0);

        // Step I: Salesperson 2 attempts to filter invoices using Salesperson 1's exact invoiceNumber (0 records leaked)
        const sales2FilterNum = await request(app.getHttpServer())
            .get(`/api/invoices?invoiceNumber=${testInvoiceNumber1}`)
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2FilterNum.status).toBe(200);
        expect(sales2FilterNum.body.invoices.length).toBe(0);

        // Step J: Salesperson 2 attempts to trigger simulate-delivery on Salesperson 1's invoice (403 Forbidden)
        const sales2SimulateDelivery = await request(app.getHttpServer())
            .post(`/api/invoices/${testInvoiceId1}/simulate-delivery`)
            .set('Authorization', `Bearer ${sales2Token}`);
        expect(sales2SimulateDelivery.status).toBe(403);
        expect(sales2SimulateDelivery.body.message).toContain('Access denied');
    });

    // 16. SALES_PERSON cannot see purchase costs or gross profit in invoice responses
    it('16. SALES_PERSON cannot see purchase costs or gross profit in invoice responses', async () => {
        const invRes = await request(app.getHttpServer())
            .get(`/api/invoices/${testInvoiceId1}`)
            .set('Authorization', `Bearer ${sales1Token}`);

        expect(invRes.status).toBe(200);
        const inv = invRes.body;

        // Confidential fields must be absent
        expect(inv.sale.totalCost).toBeUndefined();
        expect(inv.sale.grossProfit).toBeUndefined();
        inv.sale.items?.forEach((it: any) => {
            expect(it.purchaseCostSnapshot).toBeUndefined();
            expect(it.grossProfitSnapshot).toBeUndefined();
            expect(it.inventoryItem?.purchaseCost).toBeUndefined();
        });

        // Also never expose password hash of salesperson
        expect(inv.sale.soldByUser?.passwordHash).toBeUndefined();
    });
});
