import { describe, it, expect, beforeEach, vi } from 'vitest';
import { LocationsService } from './locations.service.js';
import { LocationType } from '../common/enums.js';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('LocationsService', () => {
    let service: LocationsService;
    let mockLocationRepo: any;
    let mockInventoryRepo: any;
    let mockReceivingRepo: any;

    beforeEach(() => {
        mockLocationRepo = {
            findOne: vi.fn(),
            create: vi.fn(entity => entity),
            save: vi.fn(entity => Promise.resolve({ id: 'loc-1', ...entity })),
            createQueryBuilder: vi.fn(),
            remove: vi.fn(),
        };

        mockInventoryRepo = {
            count: vi.fn(),
        };

        mockReceivingRepo = {
            count: vi.fn(),
        };

        service = new LocationsService(mockLocationRepo, mockInventoryRepo, mockReceivingRepo);
    });

    describe('create', () => {
        it('should throw ConflictException if location of that type already exists', async () => {
            mockLocationRepo.findOne.mockResolvedValueOnce({
                id: 'loc-store',
                code: 'LOC-STORE',
                type: LocationType.STORE,
            });

            await expect(
                service.create({
                    code: 'LOC-STORE-2',
                    name: 'Second Store',
                    type: LocationType.STORE,
                }),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw ConflictException if location code already exists', async () => {
            mockLocationRepo.findOne
                .mockResolvedValueOnce(null) // type check
                .mockResolvedValueOnce({ id: 'loc-other', code: 'LOC-TEST' }); // code check

            await expect(
                service.create({
                    code: 'LOC-TEST',
                    name: 'Test Location',
                    type: LocationType.GODOWN,
                }),
            ).rejects.toThrow(ConflictException);
        });
    });

    describe('remove', () => {
        it('should throw ConflictException if location holds inventory', async () => {
            mockLocationRepo.findOne.mockResolvedValue({ id: 'loc-1', name: 'Main Store' });
            mockInventoryRepo.count.mockResolvedValue(10);

            await expect(service.remove('loc-1')).rejects.toThrow(ConflictException);
        });

        it('should throw ConflictException if location holds receiving records', async () => {
            mockLocationRepo.findOne.mockResolvedValue({ id: 'loc-1', name: 'Main Store' });
            mockInventoryRepo.count.mockResolvedValue(0);
            mockReceivingRepo.count.mockResolvedValue(5);

            await expect(service.remove('loc-1')).rejects.toThrow(ConflictException);
        });
    });
});
