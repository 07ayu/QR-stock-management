import { describe, it, expect, beforeEach, vi } from 'vitest';
import { InventoryService } from './inventory.service.js';
import { InventoryItem } from './inventory-item.entity.js';
import { Location } from '../locations/location.entity.js';
import { InventoryItemStatus, LocationType, UserRole } from '../common/enums.js';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('InventoryService', () => {
    let service: InventoryService;
    let mockDataSource: any;
    let mockInventoryRepo: any;
    let mockReceivingRepo: any;
    let mockProductRepo: any;
    let mockLocationRepo: any;
    let mockStockTransferRepo: any;
    let mockManager: any;

    beforeEach(() => {
        mockInventoryRepo = {
            createQueryBuilder: vi.fn(),
            findOne: vi.fn(),
            save: vi.fn(item => Promise.resolve(item)),
        };

        mockReceivingRepo = {
            findOne: vi.fn(),
            save: vi.fn(record => Promise.resolve(record)),
        };

        mockProductRepo = {
            findOne: vi.fn(),
        };

        mockLocationRepo = {
            findOne: vi.fn(),
        };

        mockStockTransferRepo = {
            createQueryBuilder: vi.fn(),
            findOne: vi.fn(),
            save: vi.fn(item => Promise.resolve(item)),
        };

        mockManager = {
            findOne: vi.fn((entity, options) => {
                if (entity === InventoryItem) return mockInventoryRepo.findOne(options);
                if (entity === Location) return mockLocationRepo.findOne(options);
                return null;
            }),
            save: vi.fn((entity, data) => Promise.resolve(data)),
            create: vi.fn((entity, data) => data),
        };

        mockDataSource = {
            transaction: vi.fn(cb => cb(mockManager)),
            query: vi.fn(),
        };

        service = new InventoryService(
            mockDataSource,
            mockInventoryRepo,
            mockReceivingRepo,
            mockProductRepo,
            mockLocationRepo,
            mockStockTransferRepo,
        );
    });

    describe('scanItem', () => {
        it('should throw NotFoundException if item code does not exist', async () => {
            const qb = {
                leftJoinAndSelect: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue(null),
            };
            mockInventoryRepo.createQueryBuilder.mockReturnValue(qb);

            await expect(service.scanItem('NONEXISTENT', UserRole.OWNER)).rejects.toThrow(
                NotFoundException,
            );
        });

        it('should report canBeSold=false when item is at GODOWN', async () => {
            const fakeItem = {
                id: 'itm-1',
                itemCode: 'ITM-2611-0000001',
                status: InventoryItemStatus.AVAILABLE,
                purchaseCost: '300.00',
                sellingPriceAtReceipt: '600.00',
                product: { id: 'p1', sku: 'SKU-1', name: 'Shirt' },
                location: { id: 'loc-gdn', name: 'Central Godown', type: LocationType.GODOWN },
            };

            const qb = {
                leftJoinAndSelect: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue(fakeItem),
            };
            mockInventoryRepo.createQueryBuilder.mockReturnValue(qb);

            const result = await service.scanItem('ITM-2611-0000001', UserRole.SALES_PERSON);

            expect(result.canBeSold).toBe(false);
            expect(result.cannotBeSoldReason?.toUpperCase()).toContain('GODOWN');
            expect(result.cannotBeSoldReason).toContain('STORE');
            // SALES_PERSON must not see purchase cost
            expect((result as any).purchaseCost).toBeUndefined();
        });

        it('should report canBeSold=true and expose purchaseCost to OWNER when item is at STORE', async () => {
            const fakeItem = {
                id: 'itm-1',
                itemCode: 'ITM-2611-0000001',
                status: InventoryItemStatus.AVAILABLE,
                purchaseCost: '300.00',
                sellingPriceAtReceipt: '600.00',
                product: { id: 'p1', sku: 'SKU-1', name: 'Shirt' },
                location: { id: 'loc-str', name: 'Main Store', type: LocationType.STORE },
            };

            const qb = {
                leftJoinAndSelect: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue(fakeItem),
            };
            mockInventoryRepo.createQueryBuilder.mockReturnValue(qb);

            const result = await service.scanItem('ITM-2611-0000001', UserRole.OWNER);

            expect(result.canBeSold).toBe(true);
            expect(result.cannotBeSoldReason).toBeNull();
            expect(result.purchaseCost).toBe('300.00');
        });
    });

    describe('transferItem', () => {
        it('should throw BadRequestException if item is not AVAILABLE', async () => {
            mockInventoryRepo.findOne.mockResolvedValue({
                id: 'itm-1',
                status: InventoryItemStatus.SOLD,
            });

            await expect(service.transferItem('itm-1', 'loc-dest')).rejects.toThrow(
                BadRequestException,
            );
        });

        it('should throw BadRequestException if destination is inactive', async () => {
            mockInventoryRepo.findOne.mockResolvedValue({
                id: 'itm-1',
                status: InventoryItemStatus.AVAILABLE,
                location: { id: 'loc-1', name: 'Store' },
            });
            mockLocationRepo.findOne.mockResolvedValue({
                id: 'loc-dest',
                name: 'Inactive Warehouse',
                isActive: false,
            });

            await expect(service.transferItem('itm-1', 'loc-dest')).rejects.toThrow(
                BadRequestException,
            );
        });

        it('should throw BadRequestException if item is already at destination', async () => {
            mockInventoryRepo.findOne.mockResolvedValue({
                id: 'itm-1',
                status: InventoryItemStatus.AVAILABLE,
                location: { id: 'loc-same', name: 'Store' },
            });
            mockLocationRepo.findOne.mockResolvedValue({
                id: 'loc-same',
                name: 'Store',
                isActive: true,
            });

            await expect(service.transferItem('itm-1', 'loc-same')).rejects.toThrow(
                BadRequestException,
            );
        });

        it('should successfully transfer item', async () => {
            const item = {
                id: 'itm-1',
                itemCode: 'ITM-2611-0000001',
                status: InventoryItemStatus.AVAILABLE,
                location: { id: 'loc-gdn', name: 'Godown' },
            };
            mockInventoryRepo.findOne.mockResolvedValue(item);
            mockLocationRepo.findOne.mockResolvedValue({
                id: 'loc-str',
                code: 'LOC-STORE',
                name: 'Store',
                type: LocationType.STORE,
                isActive: true,
            });

            const result = await service.transferItem('itm-1', 'loc-str');
            expect(result.currentLocation.type).toBe(LocationType.STORE);
            expect(result.previousLocation).toBe('Godown');
        });
    });

    describe('updateStatus', () => {
        it('should throw BadRequestException when attempting to manually set status to SOLD', async () => {
            mockInventoryRepo.findOne.mockResolvedValue({ id: 'itm-1' });

            await expect(
                service.updateStatus('itm-1', InventoryItemStatus.SOLD),
            ).rejects.toThrow(BadRequestException);
        });

        it('should update status to DAMAGED', async () => {
            const item = { id: 'itm-1', status: InventoryItemStatus.AVAILABLE };
            mockInventoryRepo.findOne.mockResolvedValue(item);

            const result = await service.updateStatus('itm-1', InventoryItemStatus.DAMAGED);
            expect(result.status).toBe(InventoryItemStatus.DAMAGED);
        });
    });
});
