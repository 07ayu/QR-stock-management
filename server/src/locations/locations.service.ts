import {
    Injectable,
    NotFoundException,
    ConflictException,
    Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location } from './location.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';
import { ReceivingRecord } from '../inventory/receiving-record.entity.js';
import { CreateLocationDto } from './dto/create-location.dto.js';
import { UpdateLocationDto } from './dto/update-location.dto.js';
import { LocationType } from '../common/enums.js';

@Injectable()
export class LocationsService {
    private readonly logger = new Logger(LocationsService.name);

    constructor(
        @InjectRepository(Location)
        private readonly locationRepository: Repository<Location>,
        @InjectRepository(InventoryItem)
        private readonly inventoryRepository: Repository<InventoryItem>,
        @InjectRepository(ReceivingRecord)
        private readonly receivingRepository: Repository<ReceivingRecord>,
    ) {}

    async seedInitialLocations(): Promise<void> {
        const store = await this.locationRepository.findOne({
            where: { type: LocationType.STORE },
        });

        if (!store) {
            this.logger.log('Seeding initial STORE location...');
            try {
                await this.locationRepository.save(
                    this.locationRepository.create({
                        code: 'LOC-STORE',
                        name: 'Main Retail Store',
                        type: LocationType.STORE,
                        address: 'Retail Front Counter',
                        isActive: true,
                    }),
                );
            } catch (err) {
                this.logger.warn(`Could not seed STORE: ${(err as Error).message}`);
            }
        }

        const godown = await this.locationRepository.findOne({
            where: { type: LocationType.GODOWN },
        });

        if (!godown) {
            this.logger.log('Seeding initial GODOWN location...');
            try {
                await this.locationRepository.save(
                    this.locationRepository.create({
                        code: 'LOC-GODOWN',
                        name: 'Central Godown',
                        type: LocationType.GODOWN,
                        address: 'Central Bulk Storage Warehouse',
                        isActive: true,
                    }),
                );
            } catch (err) {
                this.logger.warn(`Could not seed GODOWN: ${(err as Error).message}`);
            }
        }
    }

    async create(dto: CreateLocationDto): Promise<Location> {
        // Enforce rule: Exactly one STORE and one GODOWN allowed
        const existingType = await this.locationRepository.findOne({
            where: { type: dto.type },
        });

        if (existingType) {
            throw new ConflictException(
                `A location of type "${dto.type}" already exists (${existingType.code} - ${existingType.name}). Exactly one STORE and one GODOWN are allowed in this system.`,
            );
        }

        const existingCode = await this.locationRepository.findOne({
            where: { code: dto.code.trim().toUpperCase() },
        });

        if (existingCode) {
            throw new ConflictException(`Location with code "${dto.code}" already exists`);
        }

        const location = this.locationRepository.create({
            code: dto.code.trim().toUpperCase(),
            name: dto.name.trim(),
            type: dto.type,
            address: dto.address?.trim() || null,
            isActive: true,
        });

        return this.locationRepository.save(location);
    }

    async findAll(includeInactive = false): Promise<Location[]> {
        const query = this.locationRepository.createQueryBuilder('l');
        if (!includeInactive) {
            query.where('l.isActive = :active', { active: true });
        }
        query.orderBy('l.type', 'ASC');
        return query.getMany();
    }

    async findOne(id: string): Promise<Location> {
        const location = await this.locationRepository.findOne({ where: { id } });
        if (!location) {
            throw new NotFoundException(`Location with ID "${id}" not found`);
        }
        return location;
    }

    async findByType(type: LocationType): Promise<Location | null> {
        return this.locationRepository.findOne({ where: { type } });
    }

    async update(id: string, dto: UpdateLocationDto): Promise<Location> {
        const location = await this.findOne(id);

        if (dto.name !== undefined) {
            location.name = dto.name.trim();
        }

        if (dto.address !== undefined) {
            location.address = dto.address ? dto.address.trim() : null;
        }

        if (dto.isActive !== undefined) {
            if (!dto.isActive && location.isActive) {
                // Check if active inventory items are at this location
                const activeItemsCount = await this.inventoryRepository.count({
                    where: { location: { id: location.id } },
                });
                if (activeItemsCount > 0) {
                    throw new ConflictException(
                        `Cannot deactivate location "${location.name}" because it currently holds ${activeItemsCount} inventory item(s). Transfer inventory first.`,
                    );
                }
            }
            location.isActive = dto.isActive;
        }

        return this.locationRepository.save(location);
    }

    async remove(id: string): Promise<void> {
        const location = await this.findOne(id);

        // Check inventory items
        const inventoryCount = await this.inventoryRepository.count({
            where: { location: { id: location.id } },
        });
        if (inventoryCount > 0) {
            throw new ConflictException(
                `Cannot delete location "${location.name}" because ${inventoryCount} inventory item(s) reference it. Accidental deletion of locations containing inventory is prohibited.`,
            );
        }

        // Check receiving records
        const receivingCount = await this.receivingRepository.count({
            where: { location: { id: location.id } },
        });
        if (receivingCount > 0) {
            throw new ConflictException(
                `Cannot delete location "${location.name}" because ${receivingCount} receiving record(s) reference it. Historical audit data cannot be orphaned.`,
            );
        }

        await this.locationRepository.remove(location);
    }
}
