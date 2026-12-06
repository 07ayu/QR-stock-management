import {
    Injectable,
    NotFoundException,
    BadRequestException,
    Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { InventoryItem } from './inventory-item.entity.js';
import { ReceivingRecord } from './receiving-record.entity.js';
import { StockTransfer } from './stock-transfer.entity.js';
import { Product } from '../products/product.entity.js';
import { Location } from '../locations/location.entity.js';
import { User } from '../users/user.entity.js';
import { ReceiveInventoryDto } from './dto/receive-inventory.dto.js';
import { BulkTransferDto } from './dto/bulk-transfer.dto.js';
import { InventoryQueryDto } from './dto/inventory-query.dto.js';
import { InventoryItemStatus, LocationType, UserRole } from '../common/enums.js';

@Injectable()
export class InventoryService {
    private readonly logger = new Logger(InventoryService.name);

    constructor(
        private readonly dataSource: DataSource,
        @InjectRepository(InventoryItem)
        private readonly inventoryItemRepository: Repository<InventoryItem>,
        @InjectRepository(ReceivingRecord)
        private readonly receivingRecordRepository: Repository<ReceivingRecord>,
        @InjectRepository(Product)
        private readonly productRepository: Repository<Product>,
        @InjectRepository(Location)
        private readonly locationRepository: Repository<Location>,
        @InjectRepository(StockTransfer)
        private readonly stockTransferRepository: Repository<StockTransfer>,
    ) {}

    /**
     * Complete inventory receiving workflow (OWNER only).
     * Atomically creates ReceivingRecord and N individual InventoryItem records with sequential ITM codes.
     */
    async receive(dto: ReceiveInventoryDto, user: User) {
        return this.dataSource.transaction(async manager => {
            const product = await manager.findOne(Product, {
                where: { id: dto.productId },
                relations: { category: true },
            });

            if (!product) {
                throw new NotFoundException(`Product with ID "${dto.productId}" not found`);
            }

            if (!product.isActive) {
                throw new BadRequestException(
                    `Cannot receive stock for inactive product "${product.name}" (${product.sku})`,
                );
            }

            const location = await manager.findOne(Location, {
                where: { id: dto.locationId },
            });

            if (!location) {
                throw new NotFoundException(`Location with ID "${dto.locationId}" not found`);
            }

            if (!location.isActive) {
                throw new BadRequestException(
                    `Cannot receive stock at inactive location "${location.name}"`,
                );
            }

            // Generate sequential receiving number: RCV-YYMM-XXXXXX
            const [{ seq: rcvSeqRaw }] = await manager.query(
                "SELECT nextval('receiving_number_seq') AS seq",
            );
            const now = new Date();
            const yy = String(now.getFullYear()).slice(-2);
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const receivingNumber = `RCV-${yy}${mm}-${String(rcvSeqRaw).padStart(6, '0')}`;

            // Create ReceivingRecord
            const receivingRecord = manager.create(ReceivingRecord, {
                receivingNumber,
                receivedByUser: user,
                product,
                location,
                quantity: dto.quantity,
                unitPurchaseCost: Number(dto.unitPurchaseCost).toFixed(2),
                unitSellingPrice: Number(dto.unitSellingPrice).toFixed(2),
                supplierReference: dto.supplierReference?.trim() || null,
                receivedAt: now,
            });

            const savedReceivingRecord = await manager.save(ReceivingRecord, receivingRecord);

            // Fetch N sequence values atomically from item_code_seq using generate_series
            const seqRows: Array<{ seq: string | number }> = await manager.query(
                `SELECT nextval('item_code_seq') AS seq FROM generate_series(1, $1)`,
                [dto.quantity],
            );

            // Create N InventoryItem records
            const items: InventoryItem[] = seqRows.map(row => {
                const itemCode = `ITM-${yy}${mm}-${String(row.seq).padStart(7, '0')}`;
                return manager.create(InventoryItem, {
                    itemCode,
                    product,
                    location,
                    receivingRecord: savedReceivingRecord,
                    purchaseCost: Number(dto.unitPurchaseCost).toFixed(2),
                    sellingPriceAtReceipt: Number(dto.unitSellingPrice).toFixed(2),
                    status: InventoryItemStatus.AVAILABLE,
                    receivedAt: now,
                });
            });

            const savedItems = await manager.save(InventoryItem, items);

            this.logger.log(
                `Received ${savedItems.length} units of "${product.sku}" at ${location.name} (Batch: ${receivingNumber})`,
            );

            return {
                receivingRecord: {
                    id: savedReceivingRecord.id,
                    receivingNumber: savedReceivingRecord.receivingNumber,
                    quantity: savedReceivingRecord.quantity,
                    unitPurchaseCost: savedReceivingRecord.unitPurchaseCost,
                    unitSellingPrice: savedReceivingRecord.unitSellingPrice,
                    supplierReference: savedReceivingRecord.supplierReference,
                    receivedAt: savedReceivingRecord.receivedAt,
                },
                product: {
                    id: product.id,
                    sku: product.sku,
                    name: product.name,
                    size: product.size,
                    color: product.color,
                    category: product.category?.name,
                },
                location: {
                    id: location.id,
                    code: location.code,
                    name: location.name,
                    type: location.type,
                },
                items: savedItems.map(item => ({
                    id: item.id,
                    itemCode: item.itemCode,
                    status: item.status,
                    purchaseCost: item.purchaseCost,
                    sellingPriceAtReceipt: item.sellingPriceAtReceipt,
                    qrData: item.itemCode,
                })),
            };
        });
    }

    /**
     * QR Scan lookup for an individual physical item.
     * Accessible by OWNER and SALES_PERSON.
     * Note: A scan NEVER mutates status.
     */
    async scanItem(itemCode: string, userRole: UserRole) {
        const cleanCode = itemCode.trim().toUpperCase();

        const item = await this.inventoryItemRepository
            .createQueryBuilder('item')
            .leftJoinAndSelect('item.product', 'product')
            .leftJoinAndSelect('product.category', 'category')
            .leftJoinAndSelect('item.location', 'location')
            .leftJoinAndSelect('item.receivingRecord', 'receivingRecord')
            .where('UPPER(item.itemCode) = UPPER(:cleanCode)', { cleanCode })
            .getOne();

        if (!item) {
            throw new NotFoundException(`Inventory item with code "${itemCode}" not found`);
        }

        // Restriction: Only items located at STORE can be sold.
        const isAtStore = item.location?.type === LocationType.STORE;
        const isAvailable = item.status === InventoryItemStatus.AVAILABLE;
        const canBeSold = isAtStore && isAvailable;

        let cannotBeSoldReason: string | null = null;
        if (!isAtStore) {
            cannotBeSoldReason = `Item is currently located at ${item.location?.name || 'GODOWN'}. Items must be transferred to STORE before they can be sold.`;
        } else if (!isAvailable) {
            cannotBeSoldReason = `Item is currently marked as ${item.status} and cannot be sold.`;
        }

        const isOwner = userRole === UserRole.OWNER;

        return {
            id: item.id,
            itemCode: item.itemCode,
            status: item.status,
            sellingPriceAtReceipt: item.sellingPriceAtReceipt,
            receivedAt: item.receivedAt,
            // Cost is only exposed to OWNER, never to SALES_PERSON
            ...(isOwner ? { purchaseCost: item.purchaseCost } : {}),
            canBeSold,
            cannotBeSoldReason,
            product: {
                id: item.product.id,
                sku: item.product.sku,
                name: item.product.name,
                size: item.product.size,
                color: item.product.color,
                defaultSellingPrice: item.product.defaultSellingPrice,
                category: item.product.category ? {
                    id: item.product.category.id,
                    name: item.product.category.name,
                } : null,
            },
            location: item.location ? {
                id: item.location.id,
                code: item.location.code,
                name: item.location.name,
                type: item.location.type,
            } : null,
            receivingRecord: item.receivingRecord ? {
                id: item.receivingRecord.id,
                receivingNumber: item.receivingRecord.receivingNumber,
                unitSellingPrice: item.receivingRecord.unitSellingPrice,
                receivedAt: item.receivingRecord.receivedAt,
                ...(isOwner ? { unitPurchaseCost: item.receivingRecord.unitPurchaseCost } : {}),
            } : null,
        };
    }

    /**
     * Direct transfer of an item between locations (e.g. GODOWN -> STORE or STORE -> GODOWN).
     * OWNER only. Item must be in AVAILABLE status.
     * Item location update and StockTransfer history record are committed atomically in a transaction.
     */
    async transferItem(id: string, destinationLocationId: string, currentUser?: User) {
        return this.dataSource.transaction(async manager => {
            const item = await manager.findOne(InventoryItem, {
                where: { id },
                relations: { location: true, product: true },
            });

            if (!item) {
                throw new NotFoundException(`Inventory item with ID "${id}" not found`);
            }

            if (item.status !== InventoryItemStatus.AVAILABLE) {
                throw new BadRequestException(
                    `Only AVAILABLE items can be transferred between locations. Current item status: ${item.status}`,
                );
            }

            const destination = await manager.findOne(Location, {
                where: { id: destinationLocationId },
            });

            if (!destination) {
                throw new NotFoundException(`Destination location with ID "${destinationLocationId}" not found`);
            }

            if (!destination.isActive) {
                throw new BadRequestException(
                    `Cannot transfer item to inactive location "${destination.name}"`,
                );
            }

            if (item.location?.id === destination.id) {
                throw new BadRequestException(
                    `Item is already located at "${destination.name}"`,
                );
            }

            const previousLocation = item.location;
            const previousLocationName = previousLocation?.name || 'Unknown';
            item.location = destination;
            const savedItem = await manager.save(InventoryItem, item);

            let transferRecord: StockTransfer | null = null;
            if (currentUser && previousLocation) {
                transferRecord = manager.create(StockTransfer, {
                    inventoryItem: savedItem,
                    sourceLocation: previousLocation,
                    destinationLocation: destination,
                    transferredByUser: currentUser,
                    transferredAt: new Date(),
                });
                await manager.save(StockTransfer, transferRecord);
            }

            this.logger.log(
                `Transferred item ${item.itemCode} (${item.product?.sku}) from "${previousLocationName}" to "${destination.name}" (Transfer ID: ${transferRecord?.id || 'direct'})`,
            );

            return {
                id: savedItem.id,
                itemCode: savedItem.itemCode,
                status: savedItem.status,
                transferId: transferRecord?.id,
                previousLocation: previousLocationName,
                currentLocation: {
                    id: destination.id,
                    code: destination.code,
                    name: destination.name,
                    type: destination.type,
                },
            };
        });
    }

    /**
     * Bulk transfer N AVAILABLE items for a product between two locations (e.g. GODOWN -> STORE).
     * OWNER only. Moves oldest received items first (FIFO) atomically in a single transaction.
     */
    async bulkTransfer(dto: BulkTransferDto, currentUser?: User) {
        if (dto.sourceLocationId === dto.destinationLocationId) {
            throw new BadRequestException('Source and destination locations must be different');
        }

        return this.dataSource.transaction(async manager => {
            const [source, destination] = await Promise.all([
                manager.findOne(Location, { where: { id: dto.sourceLocationId } }),
                manager.findOne(Location, { where: { id: dto.destinationLocationId } }),
            ]);

            if (!source) {
                throw new NotFoundException(`Source location with ID "${dto.sourceLocationId}" not found`);
            }
            if (!destination) {
                throw new NotFoundException(`Destination location with ID "${dto.destinationLocationId}" not found`);
            }
            if (!destination.isActive) {
                throw new BadRequestException(
                    `Cannot transfer items to inactive location "${destination.name}"`,
                );
            }

            const items = await manager
                .createQueryBuilder(InventoryItem, 'item')
                .innerJoin('item.product', 'product')
                .innerJoin('item.location', 'location')
                .where('product.id = :productId', { productId: dto.productId })
                .andWhere('location.id = :sourceLocationId', { sourceLocationId: source.id })
                .andWhere('item.status = :status', { status: InventoryItemStatus.AVAILABLE })
                .orderBy('item.receivedAt', 'ASC')
                .addOrderBy('item.createdAt', 'ASC')
                .take(dto.quantity)
                .getMany();

            if (items.length < dto.quantity) {
                throw new BadRequestException(
                    `Only ${items.length} available item(s) in "${source.name}" for this product`,
                );
            }

            const now = new Date();
            for (const item of items) {
                item.location = destination;
            }
            const savedItems = await manager.save(InventoryItem, items);

            if (currentUser) {
                const transferRecords = savedItems.map(savedItem =>
                    manager.create(StockTransfer, {
                        inventoryItem: savedItem,
                        sourceLocation: source,
                        destinationLocation: destination,
                        transferredByUser: currentUser,
                        transferredAt: now,
                    }),
                );
                await manager.save(StockTransfer, transferRecords);
            }

            this.logger.log(
                `Bulk transferred ${savedItems.length} item(s) of product ${dto.productId} from "${source.name}" to "${destination.name}"`,
            );

            return {
                movedCount: savedItems.length,
                itemCodes: savedItems.map(i => i.itemCode),
                sourceLocation: {
                    id: source.id,
                    code: source.code,
                    name: source.name,
                    type: source.type,
                },
                destinationLocation: {
                    id: destination.id,
                    code: destination.code,
                    name: destination.name,
                    type: destination.type,
                },
            };
        });
    }

    /**
     * Review persistent transfer history.
     * OWNER only.
     */
    async getTransferHistory(limit = 50, offset = 0) {
        const qb = this.stockTransferRepository
            .createQueryBuilder('t')
            .leftJoinAndSelect('t.inventoryItem', 'item')
            .leftJoinAndSelect('item.product', 'product')
            .leftJoinAndSelect('t.sourceLocation', 'source')
            .leftJoinAndSelect('t.destinationLocation', 'destination')
            .leftJoinAndSelect('t.transferredByUser', 'user')
            .orderBy('t.transferredAt', 'DESC')
            .take(limit)
            .skip(offset);

        const [transfers, total] = await qb.getManyAndCount();

        const sanitized = transfers.map(t => {
            if (t.transferredByUser) {
                delete (t.transferredByUser as Partial<User>).passwordHash;
            }
            if (t.inventoryItem) {
                delete (t.inventoryItem as Partial<InventoryItem>).purchaseCost;
            }
            return t;
        });

        return {
            transfers: sanitized,
            total,
            limit,
            offset,
        };
    }

    /**
     * Update item status (OWNER only: DAMAGED, RETURNED, or AVAILABLE).
     * SOLD status cannot be set manually.
     */
    async updateStatus(id: string, newStatus: InventoryItemStatus) {
        const item = await this.inventoryItemRepository.findOne({
            where: { id },
            relations: { location: true, product: true },
        });

        if (!item) {
            throw new NotFoundException(`Inventory item with ID "${id}" not found`);
        }

        if (newStatus === InventoryItemStatus.SOLD) {
            throw new BadRequestException(
                'Item status cannot be manually set to SOLD. Sold status is handled exclusively through sales checkout.',
            );
        }

        item.status = newStatus;
        return this.inventoryItemRepository.save(item);
    }

    /**
     * List inventory items with optional filters.
     * Mask purchaseCost if user is SALES_PERSON.
     */
    async findAll(query: InventoryQueryDto, userRole: UserRole) {
        const qb = this.inventoryItemRepository
            .createQueryBuilder('item')
            .leftJoinAndSelect('item.product', 'product')
            .leftJoinAndSelect('product.category', 'category')
            .leftJoinAndSelect('item.location', 'location')
            .leftJoinAndSelect('item.receivingRecord', 'receivingRecord');

        if (query.productId) {
            qb.andWhere('product.id = :productId', { productId: query.productId });
        }

        if (query.locationId) {
            qb.andWhere('location.id = :locationId', { locationId: query.locationId });
        }

        if (query.locationType) {
            qb.andWhere('location.type = :locationType', { locationType: query.locationType });
        }

        if (query.status) {
            qb.andWhere('item.status = :status', { status: query.status });
        }

        if (query.itemCode) {
            const code = `%${query.itemCode.trim().toLowerCase()}%`;
            qb.andWhere('LOWER(item.itemCode) LIKE :code', { code });
        }

        qb.orderBy('item.createdAt', 'DESC');

        const limit = query.limit || 50;
        const offset = query.offset || 0;
        qb.take(limit).skip(offset);

        const [items, total] = await qb.getManyAndCount();

        const isOwner = userRole === UserRole.OWNER;
        const mappedItems = items.map(item => {
            if (!isOwner) {
                delete (item as Partial<InventoryItem>).purchaseCost;
                if (item.receivingRecord) {
                    delete (item.receivingRecord as any).unitPurchaseCost;
                }
            }
            return item;
        });

        return {
            items: mappedItems,
            total,
            limit,
            offset,
        };
    }

    /**
     * Find single inventory item by ID.
     */
    async findById(id: string, userRole: UserRole) {
        const item = await this.inventoryItemRepository.findOne({
            where: { id },
            relations: {
                product: { category: true },
                location: true,
                receivingRecord: true,
            },
        });

        if (!item) {
            throw new NotFoundException(`Inventory item with ID "${id}" not found`);
        }

        if (userRole !== UserRole.OWNER) {
            delete (item as Partial<InventoryItem>).purchaseCost;
            if (item.receivingRecord) {
                delete (item.receivingRecord as any).unitPurchaseCost;
            }
        }

        return item;
    }

    /**
     * Aggregated stock summary per product across STORE and GODOWN.
     * Matches the PWA dashboard needs.
     */
    async getStockSummary() {
        return this.dataSource.query(`
            SELECT
                p.id AS "productId",
                p.sku AS "sku",
                p.name AS "productName",
                p.size AS "size",
                p.color AS "color",
                c.name AS "category",
                p.default_selling_price AS "unitPrice",
                COUNT(CASE WHEN i.status = 'AVAILABLE' AND l.type = 'STORE' THEN 1 END)::int AS "storeQty",
                COUNT(CASE WHEN i.status = 'AVAILABLE' AND l.type = 'GODOWN' THEN 1 END)::int AS "godownQty",
                COUNT(CASE WHEN i.status = 'AVAILABLE' THEN 1 END)::int AS "totalQty"
            FROM products p
            LEFT JOIN categories c ON c.id = p.category_id
            LEFT JOIN inventory_items i ON i.product_id = p.id
            LEFT JOIN locations l ON l.id = i.location_id
            WHERE p.is_active = true
            GROUP BY p.id, c.name
            ORDER BY p.name ASC
        `);
    }
}
