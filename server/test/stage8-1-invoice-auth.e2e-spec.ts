import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/users/users.service.js';
import { LocationsService } from '../src/locations/locations.service.js';
import { ProductsService } from '../src/products/products.service.js';
import { CategoriesService } from '../src/categories/categories.service.js';
import { InventoryService } from '../src/inventory/inventory.service.js';
import { UserRole, LocationType } from '../src/common/enums.js';

describe('Stage 8.1 — Priority 1: Invoice Authorization E2E Suite', () => {
  let app: INestApplication;
  let usersService: UsersService;
  let locationsService: LocationsService;
  let productsService: ProductsService;
  let categoriesService: CategoriesService;
  let inventoryService: InventoryService;

  const ownerEmail = 'stage81.owner@clothingstore.com';
  const ownerPassword = 'OwnerPassword123!';
  let ownerToken: string;

  const salesAEmail = 'stage81.salesA@clothingstore.com';
  const salesAPassword = 'SalesAPassword123!';
  let salesAToken: string;

  const salesBEmail = 'stage81.salesB@clothingstore.com';
  const salesBPassword = 'SalesBPassword123!';
  let salesBToken: string;

  let storeLocationId: string;
  let categoryId: string;
  let productId: string;

  let invoiceAId: string;
  let invoiceANumber: string;
  let saleAId: string;

  let invoiceBId: string;
  let invoiceBNumber: string;
  let saleBId: string;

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
    productsService = app.get<ProductsService>(ProductsService);
    categoriesService = app.get<CategoriesService>(CategoriesService);
    inventoryService = app.get<InventoryService>(InventoryService);

    await locationsService.seedInitialLocations();

    // 1. Ensure Owner exists
    let owner = await usersService.findByEmail(ownerEmail);
    if (!owner) {
      owner = await usersService.create({
        email: ownerEmail,
        password: ownerPassword,
        fullName: 'Stage 8.1 Owner',
        role: UserRole.OWNER,
        isActive: true,
      });
    }

    // 2. Ensure Salesperson A exists
    let salesA = await usersService.findByEmail(salesAEmail);
    if (!salesA) {
      salesA = await usersService.create({
        email: salesAEmail,
        password: salesAPassword,
        fullName: 'Stage 8.1 Salesperson A',
        role: UserRole.SALES_PERSON,
        isActive: true,
      });
    }

    // 3. Ensure Salesperson B exists
    let salesB = await usersService.findByEmail(salesBEmail);
    if (!salesB) {
      salesB = await usersService.create({
        email: salesBEmail,
        password: salesBPassword,
        fullName: 'Stage 8.1 Salesperson B',
        role: UserRole.SALES_PERSON,
        isActive: true,
      });
    }

    // Login users
    const ownerRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: ownerEmail, password: ownerPassword });
    ownerToken = ownerRes.body.accessToken;

    const salesARes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: salesAEmail, password: salesAPassword });
    salesAToken = salesARes.body.accessToken;

    const salesBRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: salesBEmail, password: salesBPassword });
    salesBToken = salesBRes.body.accessToken;

    // Get STORE location
    const locations = await locationsService.findAll();
    const storeLoc = locations.find((l) => l.type === LocationType.STORE);
    storeLocationId = storeLoc!.id;

    // Create Category
    const category = await categoriesService.create({
      name: `S81-Ethnic-${Date.now()}`,
      description: 'Stage 8.1 Testing Category',
    });
    categoryId = category.id;

    // Create Product
    const product = await productsService.create({
      name: 'Stage 8.1 Testing Kurta',
      sku: `S81-SKU-${Date.now()}`,
      categoryId,
      size: 'L',
      color: 'Navy',
      defaultSellingPrice: 1599.0,
    });
    productId = product.id;

    // Receive inventory items for Salesperson A and Salesperson B
    const rcvResA = await request(app.getHttpServer())
      .post('/api/inventory/receive')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        productId,
        locationId: storeLocationId,
        quantity: 1,
        unitPurchaseCost: 600.0,
        unitSellingPrice: 1599.0,
      });
    const itemA = rcvResA.body.items[0];

    const rcvResB = await request(app.getHttpServer())
      .post('/api/inventory/receive')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        productId,
        locationId: storeLocationId,
        quantity: 1,
        unitPurchaseCost: 600.0,
        unitSellingPrice: 1599.0,
      });
    const itemB = rcvResB.body.items[0];

    // Create Sale A (by Salesperson A)
    const saleResA = await request(app.getHttpServer())
      .post('/api/sales')
      .set('Authorization', `Bearer ${salesAToken}`)
      .send({
        customerName: 'Customer of Salesperson A',
        customerPhone: '+91 98765 11111',
        items: [{ itemId: itemA.itemCode }],
      });
    expect(saleResA.status).toBe(201);
    saleAId = saleResA.body.id;

    // Get Invoice A
    const invResA = await request(app.getHttpServer())
      .get(`/api/invoices/sale/${saleAId}`)
      .set('Authorization', `Bearer ${salesAToken}`);
    expect(invResA.status).toBe(200);
    invoiceAId = invResA.body.id;
    invoiceANumber = invResA.body.invoiceNumber;

    // Create Sale B (by Salesperson B)
    const saleResB = await request(app.getHttpServer())
      .post('/api/sales')
      .set('Authorization', `Bearer ${salesBToken}`)
      .send({
        customerName: 'Customer of Salesperson B',
        customerPhone: '+91 98765 22222',
        items: [{ itemId: itemB.itemCode }],
      });
    expect(saleResB.status).toBe(201);
    saleBId = saleResB.body.id;

    // Get Invoice B
    const invResB = await request(app.getHttpServer())
      .get(`/api/invoices/sale/${saleBId}`)
      .set('Authorization', `Bearer ${salesBToken}`);
    expect(invResB.status).toBe(200);
    invoiceBId = invResB.body.id;
    invoiceBNumber = invResB.body.invoiceNumber;
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Salesperson A accesses their own invoice by UUID (200 OK)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/invoices/${invoiceAId}`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(200);

    expect(res.body.id).toBe(invoiceAId);
    expect(res.body.invoiceNumber).toBe(invoiceANumber);
    expect(res.body.invoicePayload.customerName).toBe('Customer of Salesperson A');
  });

  it("2. Salesperson A attempts to access Salesperson B's invoice (403 Forbidden)", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/invoices/${invoiceBId}`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(403);

    expect(res.body.message).toContain('Access denied');
    expect(res.body.statusCode).toBe(403);
  });

  it("3. Salesperson A attempts access to B's invoice by invoice UUID (403 Forbidden)", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/invoices/${invoiceBId}`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(403);

    expect(res.body.message).toContain('Access denied');
  });

  it("4. Salesperson A attempts access to B's invoice by sale ID (403 Forbidden)", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/invoices/sale/${saleBId}`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(403);

    expect(res.body.message).toContain('Access denied');
  });

  it("5. Salesperson A attempts access to B's invoice by invoice number (403 Forbidden)", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/invoices/${invoiceBNumber}`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(403);

    expect(res.body.message).toContain('Access denied');
  });

  it("6. Salesperson A attempts to retry another person's invoice delivery (403 Forbidden)", async () => {
    // Attempt via POST /api/invoices/:id/retry
    const resRetry = await request(app.getHttpServer())
      .post(`/api/invoices/${invoiceBId}/retry`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(403);

    expect(resRetry.body.message).toContain('Access denied');

    // Attempt via alias POST /api/invoices/:id/send-whatsapp
    const resSend = await request(app.getHttpServer())
      .post(`/api/invoices/${invoiceBId}/send-whatsapp`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(403);

    expect(resSend.body.message).toContain('Access denied');
  });

  it("7. Salesperson A attempts to simulate delivery for another person's invoice (403 Forbidden)", async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/invoices/${invoiceBId}/simulate-delivery`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(403);

    expect(res.body.message).toContain('Access denied');
  });

  it('8. OWNER can access invoices belonging to both salespeople (200 OK)', async () => {
    // OWNER accesses Invoice A by UUID
    const resA = await request(app.getHttpServer())
      .get(`/api/invoices/${invoiceAId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(resA.body.id).toBe(invoiceAId);

    // OWNER accesses Invoice B by UUID
    const resB = await request(app.getHttpServer())
      .get(`/api/invoices/${invoiceBId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(resB.body.id).toBe(invoiceBId);

    // OWNER accesses Invoice A by sale ID
    const resSaleA = await request(app.getHttpServer())
      .get(`/api/invoices/sale/${saleAId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(resSaleA.body.id).toBe(invoiceAId);

    // OWNER accesses Invoice B by sale ID
    const resSaleB = await request(app.getHttpServer())
      .get(`/api/invoices/sale/${saleBId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(resSaleB.body.id).toBe(invoiceBId);

    // OWNER lists all invoices (sees both A and B)
    const listRes = await request(app.getHttpServer())
      .get('/api/invoices')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const ids = listRes.body.invoices.map((inv: any) => inv.id);
    expect(ids).toContain(invoiceAId);
    expect(ids).toContain(invoiceBId);
  });

  it("9. Filter queries by Salesperson A never leak Salesperson B's records", async () => {
    // Salesperson A filters by B's customer phone
    const resPhone = await request(app.getHttpServer())
      .get('/api/invoices?customerPhone=9876522222')
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(200);

    expect(resPhone.body.invoices.length).toBe(0);

    // Salesperson A filters by B's exact invoiceNumber
    const resNum = await request(app.getHttpServer())
      .get(`/api/invoices?invoiceNumber=${invoiceBNumber}`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(200);

    expect(resNum.body.invoices.length).toBe(0);
  });

  it('10. Repeated simulated delivery requests are idempotent and maintain status consistency', async () => {
    // First delivery simulation
    const firstRes = await request(app.getHttpServer())
      .post(`/api/invoices/${invoiceAId}/simulate-delivery`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(200);

    expect(firstRes.body.whatsappStatus).toBe('DELIVERED');

    // Repeated delivery simulation on already delivered invoice
    const secondRes = await request(app.getHttpServer())
      .post(`/api/invoices/${invoiceAId}/simulate-delivery`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(200);

    expect(secondRes.body.whatsappStatus).toBe('DELIVERED');

    // Verify persisted state via GET
    const getRes = await request(app.getHttpServer())
      .get(`/api/invoices/${invoiceAId}`)
      .set('Authorization', `Bearer ${salesAToken}`)
      .expect(200);

    expect(getRes.body.whatsappStatus).toBe('DELIVERED');
  });

  it('11. Concurrent retry requests are handled cleanly without duplicate dispatch anomalies', async () => {
    // Fire concurrent retry requests on Invoice B by Salesperson B
    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/invoices/${invoiceBId}/retry`)
        .set('Authorization', `Bearer ${salesBToken}`),
      request(app.getHttpServer())
        .post(`/api/invoices/${invoiceBId}/retry`)
        .set('Authorization', `Bearer ${salesBToken}`),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.body.id).toBe(invoiceBId);
    expect(res2.body.id).toBe(invoiceBId);
  });
});
