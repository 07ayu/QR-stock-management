import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProductsService } from './products.service.js';
import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('ProductsService', () => {
    let service: ProductsService;
    let mockProductRepo: any;
    let mockCategoryRepo: any;
    let mockInventoryRepo: any;
    let mockReceivingRepo: any;

    beforeEach(() => {
        mockProductRepo = {
            createQueryBuilder: vi.fn(),
            create: vi.fn(entity => entity),
            save: vi.fn(entity => Promise.resolve({ id: 'prd-1', ...entity })),
            findOne: vi.fn(),
            remove: vi.fn(),
        };

        mockCategoryRepo = {
            findOne: vi.fn(),
        };

        mockInventoryRepo = {
            count: vi.fn(),
        };

        mockReceivingRepo = {
            count: vi.fn(),
        };

        service = new ProductsService(
            mockProductRepo,
            mockCategoryRepo,
            mockInventoryRepo,
            mockReceivingRepo,
        );
    });

    describe('create', () => {
        it('should throw ConflictException if SKU already exists', async () => {
            const qb = {
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue({ id: 'p1', sku: 'SKU-001' }),
            };
            mockProductRepo.createQueryBuilder.mockReturnValue(qb);

            await expect(
                service.create({
                    sku: 'SKU-001',
                    name: 'Test Shirt',
                    categoryId: 'cat-1',
                    defaultSellingPrice: 500,
                }),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw NotFoundException if category is not found', async () => {
            const qb = {
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue(null),
            };
            mockProductRepo.createQueryBuilder.mockReturnValue(qb);
            mockCategoryRepo.findOne.mockResolvedValue(null);

            await expect(
                service.create({
                    sku: 'SKU-NEW',
                    name: 'Test Shirt',
                    categoryId: 'cat-nonexistent',
                    defaultSellingPrice: 500,
                }),
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw BadRequestException if category is inactive', async () => {
            const qb = {
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue(null),
            };
            mockProductRepo.createQueryBuilder.mockReturnValue(qb);
            mockCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Inactive Cat', isActive: false });

            await expect(
                service.create({
                    sku: 'SKU-NEW',
                    name: 'Test Shirt',
                    categoryId: 'cat-1',
                    defaultSellingPrice: 500,
                }),
            ).rejects.toThrow(BadRequestException);
        });
    });

    describe('remove', () => {
        it('should throw ConflictException if product has inventory items', async () => {
            mockProductRepo.findOne.mockResolvedValue({ id: 'prd-1', sku: 'SKU-1' });
            mockInventoryRepo.count.mockResolvedValue(5);

            await expect(service.remove('prd-1')).rejects.toThrow(ConflictException);
        });
    });
});
