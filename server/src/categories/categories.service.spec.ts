import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CategoriesService } from './categories.service.js';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('CategoriesService', () => {
    let service: CategoriesService;
    let mockCategoryRepo: any;
    let mockProductRepo: any;

    beforeEach(() => {
        mockCategoryRepo = {
            createQueryBuilder: vi.fn(),
            create: vi.fn(entity => entity),
            save: vi.fn(entity => Promise.resolve({ id: 'cat-1', ...entity })),
            findOne: vi.fn(),
            remove: vi.fn(),
        };

        mockProductRepo = {
            count: vi.fn(),
        };

        service = new CategoriesService(mockCategoryRepo, mockProductRepo);
    });

    describe('create', () => {
        it('should throw ConflictException if category name already exists', async () => {
            const qb = {
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue({ id: 'existing', name: 'Shirts' }),
            };
            mockCategoryRepo.createQueryBuilder.mockReturnValue(qb);

            await expect(
                service.create({ name: 'Shirts' }),
            ).rejects.toThrow(ConflictException);
        });

        it('should successfully create category', async () => {
            const qb = {
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue(null),
            };
            mockCategoryRepo.createQueryBuilder.mockReturnValue(qb);

            const result = await service.create({ name: 'Pants', description: 'All pants' });
            expect(result.name).toBe('Pants');
            expect(result.isActive).toBe(true);
        });
    });

    describe('findOne', () => {
        it('should throw NotFoundException if category does not exist', async () => {
            mockCategoryRepo.findOne.mockResolvedValue(null);
            await expect(service.findOne('invalid-id')).rejects.toThrow(NotFoundException);
        });
    });

    describe('remove', () => {
        it('should throw ConflictException if category has associated products', async () => {
            mockCategoryRepo.findOne.mockResolvedValue({ id: 'cat-1', name: 'Shirts' });
            mockProductRepo.count.mockResolvedValue(3);

            await expect(service.remove('cat-1')).rejects.toThrow(ConflictException);
        });
    });
});
