import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SalesService } from './sales.service.js';
import { Sale } from './sale.entity.js';
import { SaleItem } from './sale-item.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';
import { User } from '../users/user.entity.js';
import { InventoryItemStatus, LocationType, UserRole, DiscountType } from '../common/enums.js';
import { BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';

describe('SalesService', () => {
    let service: SalesService;
    let mockDataSource: any;
    let mockSaleRepo: any;
    let mockSaleItemRepo: any;
    let mockInventoryRepo: any;
    let mockManager: any;

    const mockOwnerUser: User = {
        id: 'owner-uuid-1',
        email: 'owner@store.com',
        fullName: 'Store Owner',
        passwordHash: 'secret-hash',
        role: UserRole.OWNER,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    const mockSalesPersonUser: User = {
        id: 'sales-uuid-1',
        email: 'sales@store.com',
        fullName: 'Sales Associate',
        passwordHash: 'secret-hash-sales',
        role: UserRole.SALES_PERSON,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    const mockStoreLocation = {
        id: 'loc-store-1',
        code: 'STR-01',
        name: 'Main Retail Store',
        type: LocationType.STORE,
        isActive: true,
    };

    const mockGodownLocation = {
        id: 'loc-godown-1',
        code: 'GDN-01',
        name: 'Central Godown',
        type: LocationType.GODOWN,
        isActive: true,
    };

    const mockProduct = {
        id: 'prod-uuid-1',
        sku: 'SHIRT-M-BLU',
        name: 'Linen Shirt',
        size: 'M',
        color: 'Blue',
        defaultSellingPrice: '1499.00',
    };

    beforeEach(() => {
        mockSaleRepo = {
            createQueryBuilder: vi.fn(),
            findOne: vi.fn(),
            save: vi.fn(item => Promise.resolve(item)),
        };

        mockSaleItemRepo = {
            createQueryBuilder: vi.fn(),
            findOne: vi.fn(),
            save: vi.fn(item => Promise.resolve(item)),
        };

        mockInventoryRepo = {
            createQueryBuilder: vi.fn(),
            findOne: vi.fn(),
            save: vi.fn(item => Promise.resolve(item)),
        };

        mockManager = {
            createQueryBuilder: vi.fn(),
            find: vi.fn(),
            findOne: vi.fn(),
            save: vi.fn((entity, data) => Promise.resolve(data)),
            create: vi.fn((entity, data) => ({ id: 'generated-uuid', ...data })),
            query: vi.fn().mockResolvedValue([{ seq: 42 }]),
        };

        mockDataSource = {
            transaction: vi.fn(cb => cb(mockManager)),
        };

        service = new SalesService(
            mockDataSource,
            mockSaleRepo,
            mockSaleItemRepo,
            mockInventoryRepo,
        );
    });

    it('should reject sale if item list is empty', async () => {
        await expect(
            service.createSale({
                customerName: 'John Doe',
                customerPhone: '9876543210',
                items: [],
            }, mockOwnerUser),
        ).rejects.toThrow(BadRequestException);
    });

    it('should reject sale if duplicate items are in the same request', async () => {
        await expect(
            service.createSale({
                customerName: 'John Doe',
                customerPhone: '9876543210',
                items: [
                    { itemId: 'ITM-2611-0000001' },
                    { itemId: 'itm-2611-0000001' },
                ],
            }, mockOwnerUser),
        ).rejects.toThrow(BadRequestException);
    });

    it('should reject sale if item is not found in database', async () => {
        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([]), // Nothing found
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);

        await expect(
            service.createSale({
                customerName: 'John Doe',
                customerPhone: '9876543210',
                items: [{ itemId: 'ITM-MISSING' }],
            }, mockOwnerUser),
        ).rejects.toThrow(NotFoundException);
    });

    it('should reject sale if item is located at GODOWN', async () => {
        const itemAtGodown = {
            id: 'item-uuid-1',
            itemCode: 'ITM-2611-0000001',
            purchaseCost: '500.00',
            sellingPriceAtReceipt: '1499.00',
            status: InventoryItemStatus.AVAILABLE,
            location: mockGodownLocation,
            product: mockProduct,
        };

        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([itemAtGodown]),
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);
        mockManager.find.mockResolvedValue([itemAtGodown]);

        await expect(
            service.createSale({
                customerName: 'John Doe',
                customerPhone: '9876543210',
                items: [{ itemId: 'ITM-2611-0000001' }],
            }, mockOwnerUser),
        ).rejects.toThrow(/must be transferred to STORE before sale/);
    });

    it('should reject sale if item status is DAMAGED', async () => {
        const damagedItem = {
            id: 'item-uuid-1',
            itemCode: 'ITM-2611-0000001',
            purchaseCost: '500.00',
            sellingPriceAtReceipt: '1499.00',
            status: InventoryItemStatus.DAMAGED,
            location: mockStoreLocation,
            product: mockProduct,
        };

        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([damagedItem]),
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);
        mockManager.find.mockResolvedValue([damagedItem]);

        await expect(
            service.createSale({
                customerName: 'John Doe',
                customerPhone: '9876543210',
                items: [{ itemId: 'ITM-2611-0000001' }],
            }, mockOwnerUser),
        ).rejects.toThrow(/not available for sale/);
    });

    it('should reject sale if item status is already SOLD', async () => {
        const soldItem = {
            id: 'item-uuid-1',
            itemCode: 'ITM-2611-0000001',
            purchaseCost: '500.00',
            sellingPriceAtReceipt: '1499.00',
            status: InventoryItemStatus.SOLD,
            location: mockStoreLocation,
            product: mockProduct,
        };

        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([soldItem]),
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);
        mockManager.find.mockResolvedValue([soldItem]);

        await expect(
            service.createSale({
                customerName: 'John Doe',
                customerPhone: '9876543210',
                items: [{ itemId: 'ITM-2611-0000001' }],
            }, mockOwnerUser),
        ).rejects.toThrow(/already been SOLD/);
    });

    it('should successfully commit sale, snapshot costs and profits, and mask data for SALES_PERSON', async () => {
        const availableItem = {
            id: 'item-uuid-1',
            itemCode: 'ITM-2611-0000001',
            purchaseCost: '500.00',
            sellingPriceAtReceipt: '1499.00',
            status: InventoryItemStatus.AVAILABLE,
            location: mockStoreLocation,
            product: mockProduct,
        };

        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([availableItem]),
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);
        mockManager.find.mockResolvedValue([availableItem]);
        mockManager.findOne.mockResolvedValue(null); // No existing SaleItem

        const result = await service.createSale({
            customerName: 'Priya Patel',
            customerPhone: '9876500000',
            items: [{ itemId: 'ITM-2611-0000001', salePrice: 1499.00 }],
        }, mockSalesPersonUser);

        expect(result.saleNumber).toMatch(/^SALE-\d{4}-\d{6}$/);
        expect(result.customerName).toBe('Priya Patel');
        expect(result.totalAmount).toBe('1499.00');
        expect(availableItem.status).toBe(InventoryItemStatus.SOLD);

        // Security check: SALES_PERSON must NOT see cost or profit snapshots!
        expect(result.totalCost).toBeUndefined();
        expect(result.grossProfit).toBeUndefined();
        expect(result.items[0].purchaseCostSnapshot).toBeUndefined();
        expect(result.items[0].grossProfitSnapshot).toBeUndefined();
        expect(result.soldByUser.passwordHash).toBeUndefined();
    });

    it('should expose cost and gross profit snapshots to OWNER', async () => {
        const availableItem = {
            id: 'item-uuid-1',
            itemCode: 'ITM-2611-0000001',
            purchaseCost: '500.00',
            sellingPriceAtReceipt: '1499.00',
            status: InventoryItemStatus.AVAILABLE,
            location: mockStoreLocation,
            product: mockProduct,
        };

        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([availableItem]),
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);
        mockManager.find.mockResolvedValue([availableItem]);
        mockManager.findOne.mockResolvedValue(null);

        const result = await service.createSale({
            customerName: 'Priya Patel',
            customerPhone: '9876500000',
            items: [{ itemId: 'ITM-2611-0000001', salePrice: 1500.00 }],
        }, mockOwnerUser);

        // OWNER sees calculated profit
        expect(result.totalAmount).toBe('1500.00');
        expect(result.totalCost).toBe('500.00');
        expect(result.grossProfit).toBe('1000.00'); // 1500 - 500 = 1000
        expect(result.items[0].purchaseCostSnapshot).toBe('500.00');
        expect(result.items[0].grossProfitSnapshot).toBe('1000.00');
        expect(result.soldByUser.passwordHash).toBeUndefined();
    });

    it('should reject SALES_PERSON attempting to override item selling price (403 Forbidden)', async () => {
        const availableItem = {
            id: 'item-uuid-1',
            itemCode: 'ITM-2611-0000001',
            purchaseCost: '500.00',
            sellingPriceAtReceipt: '1499.00',
            status: InventoryItemStatus.AVAILABLE,
            location: mockStoreLocation,
            product: mockProduct,
        };

        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([availableItem]),
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);
        mockManager.find.mockResolvedValue([availableItem]);
        mockManager.findOne.mockResolvedValue(null);

        await expect(
            service.createSale({
                customerName: 'Priya Patel',
                customerPhone: '9876500000',
                items: [{ itemId: 'ITM-2611-0000001', salePrice: 1200.00 }], // Discounted price
            }, mockSalesPersonUser),
        ).rejects.toThrow(/Salespeople are not authorized to override item selling prices/);
    });

    it('should permit OWNER to submit custom selling price override', async () => {
        const availableItem = {
            id: 'item-uuid-1',
            itemCode: 'ITM-2611-0000001',
            purchaseCost: '500.00',
            sellingPriceAtReceipt: '1499.00',
            status: InventoryItemStatus.AVAILABLE,
            location: mockStoreLocation,
            product: mockProduct,
        };

        const mockQb = {
            setLock: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            getMany: vi.fn().mockResolvedValue([availableItem]),
        };
        mockManager.createQueryBuilder.mockReturnValue(mockQb);
        mockManager.find.mockResolvedValue([availableItem]);
        mockManager.findOne.mockResolvedValue(null);

        const result = await service.createSale({
            customerName: 'VIP Customer',
            customerPhone: '9876500000',
            items: [{ itemId: 'ITM-2611-0000001', salePrice: 1200.00 }],
        }, mockOwnerUser);

        expect(result.totalAmount).toBe('1200.00');
        expect(result.totalCost).toBe('500.00');
        expect(result.grossProfit).toBe('700.00');
    });

    describe('Sale-Level Discounts (Stage 6.5)', () => {
        const createTwoItems = () => [
            {
                id: 'item-uuid-1',
                itemCode: 'ITM-2611-0000001',
                purchaseCost: '400.00',
                sellingPriceAtReceipt: '1000.00',
                status: InventoryItemStatus.AVAILABLE,
                location: mockStoreLocation,
                product: mockProduct,
            },
            {
                id: 'item-uuid-2',
                itemCode: 'ITM-2611-0000002',
                purchaseCost: '600.00',
                sellingPriceAtReceipt: '2000.00',
                status: InventoryItemStatus.AVAILABLE,
                location: mockStoreLocation,
                product: mockProduct,
            },
        ];

        it('should allow OWNER to apply percentage discount (10%)', async () => {
            const items = createTwoItems();
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(items),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(items);
            mockManager.findOne.mockResolvedValue(null);

            const result = await service.createSale({
                customerName: 'Discounted Customer',
                customerPhone: '9876543210',
                items: [
                    { itemId: 'ITM-2611-0000001' },
                    { itemId: 'ITM-2611-0000002' },
                ],
                discountType: DiscountType.PERCENTAGE,
                discountValue: 10,
            }, mockOwnerUser);

            // Subtotal = 1000 + 2000 = 3000
            // 10% discount = 300
            // Total amount = 2700
            expect(result.subtotal).toBe('3000.00');
            expect(result.discountType).toBe(DiscountType.PERCENTAGE);
            expect(result.discountValue).toBe('10.00');
            expect(result.discountAmount).toBe('300.00');
            expect(result.totalAmount).toBe('2700.00');

            // Proportional allocation:
            // Item 1 (1000/3000 = 1/3): 100 discount, net revenue = 900, cost = 400, profit = 500
            // Item 2 (2000/3000 = 2/3): 200 discount, net revenue = 1800, cost = 600, profit = 1200
            expect(result.items[0].allocatedDiscount).toBe('100.00');
            expect(result.items[0].grossProfitSnapshot).toBe('500.00');
            expect(result.items[1].allocatedDiscount).toBe('200.00');
            expect(result.items[1].grossProfitSnapshot).toBe('1200.00');

            // Total profit = 1700 (2700 - 1000 total cost)
            expect(result.totalCost).toBe('1000.00');
            expect(result.grossProfit).toBe('1700.00');
        });

        it('should allow OWNER to apply fixed amount discount (₹500)', async () => {
            const items = createTwoItems();
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(items),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(items);
            mockManager.findOne.mockResolvedValue(null);

            const result = await service.createSale({
                customerName: 'Fixed Discount Customer',
                customerPhone: '9876543210',
                items: [
                    { itemId: 'ITM-2611-0000001' },
                    { itemId: 'ITM-2611-0000002' },
                ],
                discountType: DiscountType.FIXED_AMOUNT,
                discountValue: 500,
            }, mockOwnerUser);

            expect(result.subtotal).toBe('3000.00');
            expect(result.discountType).toBe(DiscountType.FIXED_AMOUNT);
            expect(result.discountValue).toBe('500.00');
            expect(result.discountAmount).toBe('500.00');
            expect(result.totalAmount).toBe('2500.00');
            expect(result.totalCost).toBe('1000.00');
            expect(result.grossProfit).toBe('1500.00'); // 2500 - 1000 = 1500
        });

        it('should deterministically assign rounding remainder to final line item', async () => {
            // Three items of 100.00 each -> subtotal 300.00
            // Discount 10.00 fixed
            // Item 1 share: round(100 * 10 / 300) = round(3.333...) = 3.33
            // Item 2 share: round(100 * 10 / 300) = 3.33
            // Item 3 share: 10.00 - (3.33 + 3.33) = 3.34
            const threeItems = [
                {
                    id: 'itm-1',
                    itemCode: 'ITM-01',
                    purchaseCost: '50.00',
                    sellingPriceAtReceipt: '100.00',
                    status: InventoryItemStatus.AVAILABLE,
                    location: mockStoreLocation,
                    product: mockProduct,
                },
                {
                    id: 'itm-2',
                    itemCode: 'ITM-02',
                    purchaseCost: '50.00',
                    sellingPriceAtReceipt: '100.00',
                    status: InventoryItemStatus.AVAILABLE,
                    location: mockStoreLocation,
                    product: mockProduct,
                },
                {
                    id: 'itm-3',
                    itemCode: 'ITM-03',
                    purchaseCost: '50.00',
                    sellingPriceAtReceipt: '100.00',
                    status: InventoryItemStatus.AVAILABLE,
                    location: mockStoreLocation,
                    product: mockProduct,
                },
            ];

            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(threeItems),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(threeItems);
            mockManager.findOne.mockResolvedValue(null);

            const result = await service.createSale({
                customerName: 'Rounding Customer',
                customerPhone: '9876543210',
                items: [
                    { itemId: 'ITM-01' },
                    { itemId: 'ITM-02' },
                    { itemId: 'ITM-03' },
                ],
                discountType: DiscountType.FIXED_AMOUNT,
                discountValue: 10,
            }, mockOwnerUser);

            expect(result.items[0].allocatedDiscount).toBe('3.33');
            expect(result.items[1].allocatedDiscount).toBe('3.33');
            expect(result.items[2].allocatedDiscount).toBe('3.34'); // Deterministic remainder

            const sumAllocated = Number(result.items[0].allocatedDiscount) +
                                 Number(result.items[1].allocatedDiscount) +
                                 Number(result.items[2].allocatedDiscount);
            expect(sumAllocated.toFixed(2)).toBe('10.00');
        });

        it('should strictly reject SALES_PERSON submitting a discount (403 Forbidden)', async () => {
            await expect(
                service.createSale({
                    customerName: 'Attacker',
                    customerPhone: '9876543210',
                    items: [{ itemId: 'ITM-2611-0000001' }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 20,
                }, mockSalesPersonUser),
            ).rejects.toThrow(ForbiddenException);
        });

        it('should allow 100% discount resulting in 0 payable amount', async () => {
            const items = createTwoItems();
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(items),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(items);
            mockManager.findOne.mockResolvedValue(null);

            const result = await service.createSale({
                customerName: 'Free Promo Customer',
                customerPhone: '9876543210',
                items: [
                    { itemId: 'ITM-2611-0000001' },
                    { itemId: 'ITM-2611-0000002' },
                ],
                discountType: DiscountType.PERCENTAGE,
                discountValue: 100,
            }, mockOwnerUser);

            expect(result.subtotal).toBe('3000.00');
            expect(result.discountAmount).toBe('3000.00');
            expect(result.totalAmount).toBe('0.00');
            expect(result.grossProfit).toBe('-1000.00'); // 0 - 1000 = -1000
        });

        it('should reject percentage discount exceeding 100%', async () => {
            const items = createTwoItems();
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(items),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(items);
            mockManager.findOne.mockResolvedValue(null);

            await expect(
                service.createSale({
                    customerName: 'Bad Customer',
                    customerPhone: '9876543210',
                    items: [{ itemId: 'ITM-2611-0000001' }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 105,
                }, mockOwnerUser),
            ).rejects.toThrow(/Percentage discount cannot exceed 100%/);
        });

        it('should reject fixed discount exceeding subtotal', async () => {
            const singleItem = createTwoItems().slice(0, 1);
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(singleItem),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(singleItem);
            mockManager.findOne.mockResolvedValue(null);

            await expect(
                service.createSale({
                    customerName: 'Over Fixed Customer',
                    customerPhone: '9876543210',
                    items: [{ itemId: 'ITM-2611-0000001' }], // subtotal = 1000
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: 1500,
                }, mockOwnerUser),
            ).rejects.toThrow(/cannot exceed the sale subtotal/);
        });

        it('should reject negative discount values', async () => {
            await expect(
                service.createSale({
                    customerName: 'Negative Discount Customer',
                    customerPhone: '9876543210',
                    items: [{ itemId: 'ITM-2611-0000001' }],
                    discountType: DiscountType.FIXED_AMOUNT,
                    discountValue: -50,
                }, mockOwnerUser),
            ).rejects.toThrow(/Discount value cannot be negative/);
        });

        it('should reject discount value with more than 2 decimal places', async () => {
            await expect(
                service.createSale({
                    customerName: 'Precision Customer',
                    customerPhone: '9876543210',
                    items: [{ itemId: 'ITM-2611-0000001' }],
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 10.555,
                }, mockOwnerUser),
            ).rejects.toThrow(/Discount value cannot have more than 2 decimal places/);
        });

        it('should reject discountValue provided without discountType', async () => {
            await expect(
                service.createSale({
                    customerName: 'Missing Type Customer',
                    customerPhone: '9876543210',
                    items: [{ itemId: 'ITM-2611-0000001' }],
                    discountValue: 50,
                }, mockOwnerUser),
            ).rejects.toThrow(/discountType must be specified/);
        });

        it('should work seamlessly with OWNER custom unit price override + sale discount simultaneously', async () => {
            const items = createTwoItems();
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(items),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(items);
            mockManager.findOne.mockResolvedValue(null);

            // Item 1 overridden to 800 (from 1000)
            // Item 2 unchanged at 2000
            // Subtotal = 2800
            // 10% discount = 280
            // Final total = 2520
            const result = await service.createSale({
                customerName: 'Combo Customer',
                customerPhone: '9876543210',
                items: [
                    { itemId: 'ITM-2611-0000001', salePrice: 800.00 },
                    { itemId: 'ITM-2611-0000002' },
                ],
                discountType: DiscountType.PERCENTAGE,
                discountValue: 10,
            }, mockOwnerUser);

            expect(result.subtotal).toBe('2800.00');
            expect(result.discountAmount).toBe('280.00');
            expect(result.totalAmount).toBe('2520.00');
            expect(result.totalCost).toBe('1000.00'); // 400 + 600
            expect(result.grossProfit).toBe('1520.00'); // 2520 - 1000 = 1520
        });

        it('should reject duplicate item IDs in sale request before database operations', async () => {
            await expect(
                service.createSale({
                    customerName: 'Dup Customer',
                    customerPhone: '9876543210',
                    items: [
                        { itemId: 'ITM-2611-0000001' },
                        { itemId: 'itm-2611-0000001' },
                    ],
                }, mockOwnerUser),
            ).rejects.toThrow(/Duplicate items detected in sale request/);
        });

        it('should rethrow non-idempotency unique violations (code 23505 on different constraint)', async () => {
            const items = createTwoItems();
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue(items),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue(items);
            mockManager.findOne.mockResolvedValue(null);

            // Simulate unrelated unique constraint error (e.g. sale_number collision)
            const unrelatedUniqueError: any = new Error('duplicate key value violates unique constraint');
            unrelatedUniqueError.code = '23505';
            unrelatedUniqueError.constraint = 'UQ_sales_sale_number';
            mockDataSource.transaction.mockRejectedValueOnce(unrelatedUniqueError);

            await expect(
                service.createSale({
                    customerName: 'Test Customer',
                    customerPhone: '9876543210',
                    items: [{ itemId: 'ITM-2611-0000001' }],
                }, mockOwnerUser, 'KEY-TEST-CONSTR'),
            ).rejects.toThrow('duplicate key value violates unique constraint');
        });

        it('should preserve committed sale when invoice generation throws an error', async () => {
            const items = createTwoItems();
            const mockQb = {
                setLock: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getMany: vi.fn().mockResolvedValue([items[0]]),
            };
            mockManager.createQueryBuilder.mockReturnValue(mockQb);
            mockManager.find.mockResolvedValue([items[0]]);
            mockManager.findOne.mockResolvedValue(null);

            const mockInvoicesService: any = {
                generateInvoiceForSale: vi.fn().mockRejectedValue(new Error('Simulated invoice failure')),
            };

            const serviceWithInvoices = new SalesService(
                mockDataSource,
                mockSaleRepo,
                mockSaleItemRepo,
                mockInventoryRepo,
                mockInvoicesService,
            );

            const result = await serviceWithInvoices.createSale({
                customerName: 'Preserve Sale Customer',
                customerPhone: '9876543210',
                items: [{ itemId: 'ITM-2611-0000001' }],
            }, mockOwnerUser);

            // Sale is successfully returned despite invoice generation failure
            expect(result).toBeDefined();
            expect(result.saleNumber).toBe('SALE-2611-000042');
            expect(mockInvoicesService.generateInvoiceForSale).toHaveBeenCalled();
        });
    });
});
