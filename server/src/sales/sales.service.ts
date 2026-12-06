import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ForbiddenException,
    ConflictException,
    Logger,
    Optional,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { Sale } from './sale.entity.js';
import { SaleItem } from './sale-item.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';
import { User } from '../users/user.entity.js';
import { CreateSaleDto, CreateSaleItemDto } from './dto/create-sale.dto.js';
import { QuerySaleDto } from './dto/query-sale.dto.js';
import { InventoryItemStatus, LocationType, UserRole, DiscountType } from '../common/enums.js';
import { InvoicesService } from '../invoices/invoices.service.js';

@Injectable()
export class SalesService {
    private readonly logger = new Logger(SalesService.name);

    constructor(
        private readonly dataSource: DataSource,
        @InjectRepository(Sale)
        private readonly saleRepository: Repository<Sale>,
        @InjectRepository(SaleItem)
        private readonly saleRepositoryItem: Repository<SaleItem>,
        @InjectRepository(InventoryItem)
        private readonly inventoryItemRepository: Repository<InventoryItem>,
        @Optional()
        private readonly invoicesService?: InvoicesService,
    ) {}

    /**
     * Canonicalize financial amounts (INR) via integer paise calculation.
     */
    private canonicalizePaise(val: number | string | undefined | null): string {
        if (val === undefined || val === null) return '0.00';
        const num = Number(val);
        if (isNaN(num)) return '0.00';
        const paise = Math.round(num * 100);
        return (paise / 100).toFixed(2);
    }

    /**
     * Genuinely and consistently normalize customer phone numbers.
     * Strips whitespace, hyphens, and brackets while preserving digits, '+' and uppercase alphanumeric test flags.
     */
    private normalizeCustomerPhone(phone?: string): string {
        if (!phone) return '';
        return phone.trim().replace(/[\s\-()]/g, '').toUpperCase();
    }

    /**
     * Canonicalize item identifier to match exact PostgreSQL lookup semantics.
     * UUIDs are lowercased; sequential QR item codes are uppercased.
     */
    private canonicalizeItemId(rawId: string): string {
        const trimmed = (rawId || '').trim();
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);
        return isUuid ? trimmed.toLowerCase() : trimmed.toUpperCase();
    }

    /**
     * Compute a deterministic SHA-256 fingerprint of the normalized sale request payload.
     * Incorporates every field in CreateSaleDto that affects the financial and physical sale result.
     */
    private computeRequestFingerprint(dto: CreateSaleDto): string {
        const normalizedItems = (dto.items || [])
            .map(i => ({
                itemId: this.canonicalizeItemId(i.itemId),
                salePrice: i.salePrice !== undefined && i.salePrice !== null ? this.canonicalizePaise(i.salePrice) : null,
            }))
            .sort((a, b) => a.itemId.localeCompare(b.itemId)); // Deterministic lexical order

        const normalizedPayload = {
            customerName: dto.customerName ? dto.customerName.trim().toLowerCase() : '',
            customerPhone: this.normalizeCustomerPhone(dto.customerPhone),
            discountType: dto.discountType || null,
            discountValue:
                dto.discountValue !== undefined && dto.discountValue !== null
                    ? this.canonicalizePaise(dto.discountValue)
                    : '0.00',
            items: normalizedItems,
        };

        return createHash('sha256').update(JSON.stringify(normalizedPayload)).digest('hex');
    }

    /**
     * Process a new transactional retail sale.
     * Atomically locks candidate items, validates STORE location and AVAILABLE status,
     * snapshots purchase costs and gross profits, records Sale & SaleItems, and marks items SOLD.
     * Optionally enforces request-level idempotency via Idempotency-Key.
     */
    async createSale(dto: CreateSaleDto, currentUser: User, idempotencyKey?: string) {
        if (!dto.items || dto.items.length === 0) {
            throw new BadRequestException('A sale must include at least one inventory item.');
        }

        // Check for duplicate item identifiers within the same request before row locking or idempotency hashing
        const rawIds = dto.items.map(i => this.canonicalizeItemId(i.itemId));
        const uniqueSet = new Set(rawIds);
        if (uniqueSet.size !== rawIds.length) {
            throw new BadRequestException('Duplicate items detected in sale request. Each physical item can only be sold once.');
        }

        // Clean & validate idempotency key if provided
        const cleanKey =
            idempotencyKey && typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
                ? idempotencyKey.trim()
                : null;

        if (cleanKey && cleanKey.length > 255) {
            throw new BadRequestException('Idempotency-Key must not exceed 255 characters.');
        }

        const requestHash = cleanKey ? this.computeRequestFingerprint(dto) : null;

        // Fast pre-check: Scoped strictly to authenticated user and idempotency key
        if (cleanKey && requestHash) {
            const existingSale = await this.saleRepository.findOne({
                where: {
                    soldByUser: { id: currentUser.id },
                    idempotencyKey: cleanKey,
                },
                relations: {
                    soldByUser: true,
                    items: {
                        inventoryItem: { product: { category: true }, location: true },
                    },
                },
            });

            if (existingSale) {
                // Different payload check returns 409 Conflict
                if (existingSale.requestHash !== requestHash) {
                    throw new ConflictException(
                        'Idempotency key has already been used with a different request payload.',
                    );
                }

                // Safely ensure invoice is generated or recovered if missing from earlier interrupted attempt
                if (this.invoicesService) {
                    try {
                        await this.invoicesService.generateInvoiceForSale(existingSale.id, currentUser);
                    } catch (err: any) {
                        this.logger.error(
                            `[INVOICE_RECOVERY_FAILURE] Failed to recover invoice for existing sale ${existingSale.saleNumber} (sale ID: ${existingSale.id}): ${err.message}`,
                            err.stack,
                        );
                    }
                }

                // Replay returns original sale (sanitized for caller role)
                return this.sanitizeSale(existingSale, currentUser.role);
            }
        }

        // Strict authorization: Salespeople cannot submit or apply discounts
        if (currentUser.role === UserRole.SALES_PERSON) {
            if (dto.discountType !== undefined || dto.discountValue !== undefined) {
                throw new ForbiddenException(
                    'Salespeople are not authorized to apply discounts. Only OWNER can apply a sale discount.',
                );
            }
        }

        // Fail-fast validation of discount parameters (OWNER only)
        let discountType: DiscountType | null = null;
        let discountValue = 0;

        if (dto.discountType !== undefined && dto.discountType !== null) {
            discountType = dto.discountType;
            if (dto.discountValue !== undefined && dto.discountValue !== null) {
                discountValue = Number(dto.discountValue);
            }
        } else if (dto.discountValue !== undefined && dto.discountValue !== null && Number(dto.discountValue) > 0) {
            throw new BadRequestException('discountType must be specified when discountValue is provided.');
        }

        if (discountValue < 0) {
            throw new BadRequestException('Discount value cannot be negative.');
        }

        // Decimal-safe precision validation: discountValue cannot exceed 2 decimal places
        const decStr = String(discountValue).split('.')[1];
        if (decStr && decStr.length > 2) {
            throw new BadRequestException('Discount value cannot have more than 2 decimal places.');
        }

        if (discountType === DiscountType.PERCENTAGE && discountValue > 100) {
            throw new BadRequestException('Percentage discount cannot exceed 100%.');
        }

        let isReplay = false;
        let committedSale: Sale;

        try {
            committedSale = await this.dataSource.transaction(async manager => {
                // Fast path for concurrent requests: check if already completed
                if (cleanKey && requestHash) {
                    const existingSaleInTx = await manager.findOne(Sale, {
                        where: {
                            soldByUser: { id: currentUser.id },
                            idempotencyKey: cleanKey,
                        },
                        relations: {
                            soldByUser: true,
                            items: {
                                inventoryItem: {
                                    product: { category: true },
                                    location: true,
                                },
                            },
                        },
                    });

                    if (existingSaleInTx) {
                        if (existingSaleInTx.requestHash !== requestHash) {
                            throw new ConflictException(
                                'Idempotency key has already been used with a different request payload.',
                            );
                        }
                        isReplay = true;
                        return existingSaleInTx;
                    }
                }

                const isUuid = (val: string) =>
                /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

            const uuidList = dto.items.filter(i => isUuid(i.itemId.trim())).map(i => i.itemId.trim());
            const codeList = dto.items.filter(i => !isUuid(i.itemId.trim())).map(i => i.itemId.trim().toUpperCase());

            // 1. Acquire pessimistic row-level lock (SELECT FOR UPDATE) on candidate items
            const qb = manager.createQueryBuilder(InventoryItem, 'item')
                .setLock('pessimistic_write');

            if (uuidList.length > 0 && codeList.length > 0) {
                qb.where('(item.id IN (:...uuidList) OR UPPER(item.itemCode) IN (:...codeList))', {
                    uuidList,
                    codeList,
                });
            } else if (uuidList.length > 0) {
                qb.where('item.id IN (:...uuidList)', { uuidList });
            } else {
                qb.where('UPPER(item.itemCode) IN (:...codeList)', { codeList });
            }

            const lockedItems = await qb.getMany();

            if (lockedItems.length !== dto.items.length) {
                const foundIdentifiers = new Set([
                    ...lockedItems.map(i => i.id.toLowerCase()),
                    ...lockedItems.map(i => i.itemCode.toUpperCase()),
                ]);

                const missing = dto.items.find(
                    i => !foundIdentifiers.has(i.itemId.trim().toLowerCase()) &&
                         !foundIdentifiers.has(i.itemId.trim().toUpperCase()),
                );

                throw new NotFoundException(
                    `Inventory item "${missing?.itemId}" was not found. Complete sale rolled back.`,
                );
            }

            // 2. Fetch full relations (product, location) for the locked items
            const fullItems = await manager.find(InventoryItem, {
                where: { id: In(lockedItems.map(i => i.id)) },
                relations: {
                    product: { category: true },
                    location: true,
                },
            });

            // Check if this sale was already committed by a concurrent request while waiting for the row lock
            if (cleanKey && requestHash) {
                const existingSaleAfterLock = await manager.findOne(Sale, {
                    where: {
                        soldByUser: { id: currentUser.id },
                        idempotencyKey: cleanKey,
                    },
                    relations: {
                        soldByUser: true,
                        items: {
                            inventoryItem: { product: { category: true }, location: true },
                        },
                    },
                });

                if (existingSaleAfterLock) {
                    if (existingSaleAfterLock.requestHash !== requestHash) {
                        throw new ConflictException(
                            'Idempotency key has already been used with a different request payload.',
                        );
                    }
                    isReplay = true;
                    return existingSaleAfterLock;
                }
            }

            // 3. Strict business validation for every item
            for (const item of fullItems) {
                // Rule 1: Item must be AVAILABLE
                if (item.status === InventoryItemStatus.SOLD) {
                    throw new BadRequestException(
                        `Item ${item.itemCode} has already been SOLD. A physical item cannot be sold multiple times.`,
                    );
                }

                if (item.status !== InventoryItemStatus.AVAILABLE) {
                    throw new BadRequestException(
                        `Item ${item.itemCode} is not available for sale. Current status: ${item.status}.`,
                    );
                }

                // Rule 2: Item must be physically located at STORE
                if (!item.location || item.location.type !== LocationType.STORE) {
                    const locName = item.location ? item.location.name : 'Unknown';
                    const locType = item.location ? item.location.type : 'NONE';
                    throw new BadRequestException(
                        `Item ${item.itemCode} cannot be sold. It is located at "${locName}" (${locType}). Items at GODOWN must be transferred to STORE before sale.`,
                    );
                }

                // Rule 3: Enforce single-sale integrity via existing sale_items lookup
                const existingSaleItem = await manager.findOne(SaleItem, {
                    where: { inventoryItem: { id: item.id } },
                    relations: { sale: true },
                });
                if (existingSaleItem) {
                    throw new BadRequestException(
                        `Item ${item.itemCode} is already recorded in sale #${existingSaleItem.sale?.saleNumber || existingSaleItem.id}.`,
                    );
                }
            }

            // 4. Map sale prices and calculate pre-discount subtotal in integer paise
            const itemDtoMap = new Map<string, CreateSaleItemDto>();
            for (const it of dto.items) {
                itemDtoMap.set(it.itemId.trim().toLowerCase(), it);
                itemDtoMap.set(it.itemId.trim().toUpperCase(), it);
            }

            let subtotalPaise = 0;
            const preparedItems: Array<{
                inventoryItem: InventoryItem;
                salePrice: number;
                purchaseCostSnapshot: number;
                allocatedDiscount: number;
                grossProfitSnapshot: number;
            }> = [];

            for (const item of fullItems) {
                const itemDto = itemDtoMap.get(item.id.toLowerCase()) || itemDtoMap.get(item.itemCode.toUpperCase());
                let salePrice: number;

                if (itemDto?.salePrice !== undefined && itemDto.salePrice !== null) {
                    if (
                        currentUser.role === UserRole.SALES_PERSON &&
                        Number(itemDto.salePrice) !== Number(item.sellingPriceAtReceipt)
                    ) {
                        throw new ForbiddenException(
                            `Salespeople are not authorized to override item selling prices. Item "${item.itemCode}" must be sold at catalog price (₹${item.sellingPriceAtReceipt}). Only OWNER can apply custom pricing.`,
                        );
                    }
                    salePrice = Number(itemDto.salePrice);
                } else {
                    salePrice = Number(item.sellingPriceAtReceipt);
                }

                if (isNaN(salePrice) || salePrice < 0) {
                    throw new BadRequestException(
                        `Invalid sale price for item ${item.itemCode}: ${salePrice}`,
                    );
                }

                const purchaseCostSnapshot = Number(item.purchaseCost);
                const itemSalePricePaise = Math.round(salePrice * 100);
                subtotalPaise += itemSalePricePaise;

                preparedItems.push({
                    inventoryItem: item,
                    salePrice,
                    purchaseCostSnapshot,
                    allocatedDiscount: 0,
                    grossProfitSnapshot: 0,
                });
            }

            // 6. Calculate monetary discount amount and final payable amount using integer arithmetic
            let discountAmountPaise = 0;
            let persistedDiscountType: DiscountType | null = null;
            let persistedDiscountValue = 0;

            if (discountType && discountValue > 0) {
                persistedDiscountType = discountType;
                persistedDiscountValue = discountValue;

                if (discountType === DiscountType.PERCENTAGE) {
                    discountAmountPaise = Math.round((subtotalPaise * discountValue) / 100);
                } else if (discountType === DiscountType.FIXED_AMOUNT) {
                    discountAmountPaise = Math.round(discountValue * 100);
                    if (discountAmountPaise > subtotalPaise) {
                        throw new BadRequestException(
                            `Fixed discount amount (₹${discountValue.toFixed(2)}) cannot exceed the sale subtotal (₹${(subtotalPaise / 100).toFixed(2)}).`,
                        );
                    }
                }
            }

            const finalPayablePaise = subtotalPaise - discountAmountPaise;
            const subtotal = subtotalPaise / 100;
            const discountAmount = discountAmountPaise / 100;
            const finalPayable = finalPayablePaise / 100;

            // 7. Deterministically allocate discount proportionally across line items
            // Remainder is assigned to the final line item so sum(allocated) === discountAmount exactly
            let allocatedSumPaise = 0;
            for (let i = 0; i < preparedItems.length; i++) {
                const prep = preparedItems[i];
                const itemSalePricePaise = Math.round(prep.salePrice * 100);
                const itemPurchaseCostPaise = Math.round(prep.purchaseCostSnapshot * 100);

                let itemAllocatedDiscountPaise = 0;
                if (discountAmountPaise > 0 && subtotalPaise > 0) {
                    if (i === preparedItems.length - 1) {
                        itemAllocatedDiscountPaise = discountAmountPaise - allocatedSumPaise;
                    } else {
                        itemAllocatedDiscountPaise = Math.round((itemSalePricePaise * discountAmountPaise) / subtotalPaise);
                        allocatedSumPaise += itemAllocatedDiscountPaise;
                    }
                }

                const netLineRevenuePaise = itemSalePricePaise - itemAllocatedDiscountPaise;
                const itemGrossProfitPaise = netLineRevenuePaise - itemPurchaseCostPaise;

                prep.allocatedDiscount = itemAllocatedDiscountPaise / 100;
                prep.grossProfitSnapshot = itemGrossProfitPaise / 100;
            }

            // 8. Generate sequential sale number: SALE-YYMM-XXXXXX
            const [{ seq: saleSeqRaw }] = await manager.query(
                "SELECT nextval('sale_number_seq') AS seq",
            );
            const now = new Date();
            const yy = String(now.getFullYear()).slice(-2);
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const saleNumber = `SALE-${yy}${mm}-${String(saleSeqRaw).padStart(6, '0')}`;

            // 9. Persist Sale record with full immutable financial snapshot and idempotency key
            const sale = manager.create(Sale, {
                saleNumber,
                customerName: dto.customerName?.trim() || 'Walk-in Customer',
                customerPhone: dto.customerPhone?.trim() || '—',
                subtotal: subtotal.toFixed(2),
                discountType: persistedDiscountType,
                discountValue: persistedDiscountValue.toFixed(2),
                discountAmount: discountAmount.toFixed(2),
                totalAmount: finalPayable.toFixed(2),
                soldByUser: currentUser,
                soldAt: now,
                idempotencyKey: cleanKey,
                requestHash,
            });

            const savedSale = await manager.save(Sale, sale);

            // 10. Persist SaleItem records with line discount, cost, profit, and category snapshots
            const saleItemsToSave = preparedItems.map(prep => {
                return manager.create(SaleItem, {
                    sale: savedSale,
                    inventoryItem: prep.inventoryItem,
                    salePrice: prep.salePrice.toFixed(2),
                    allocatedDiscount: prep.allocatedDiscount.toFixed(2),
                    purchaseCostSnapshot: prep.purchaseCostSnapshot.toFixed(2),
                    grossProfitSnapshot: prep.grossProfitSnapshot.toFixed(2),
                    categoryNameSnapshot: prep.inventoryItem.product?.category?.name || 'Uncategorized',
                });
            });

            const savedSaleItems = await manager.save(SaleItem, saleItemsToSave);

            // 11. Deduct physical inventory: Mark all items as SOLD
            for (const item of fullItems) {
                item.status = InventoryItemStatus.SOLD;
            }
            await manager.save(InventoryItem, fullItems);

            this.logger.log(
                `Recorded sale ${savedSale.saleNumber} (${fullItems.length} items, total: ₹${savedSale.totalAmount}) by user "${currentUser.email}"`,
            );

            // Associate saved items with sale for response
            savedSale.items = savedSaleItems;

            return savedSale;
        });
        } catch (err: any) {
            // Handle Postgres unique constraint violation (23505) under tight concurrency
            // Specifically verify constraint UQ_sales_user_idempotency_key so other unique violations are not masked
            const isIdempotencyConflict =
                err?.code === '23505' &&
                (err.constraint === 'UQ_sales_user_idempotency_key' ||
                    err.driverError?.constraint === 'UQ_sales_user_idempotency_key' ||
                    (typeof err.detail === 'string' && err.detail.includes('UQ_sales_user_idempotency_key')));

            if (isIdempotencyConflict && cleanKey && requestHash) {
                const existingSaleAfterConflict = await this.saleRepository.findOne({
                    where: {
                        soldByUser: { id: currentUser.id },
                        idempotencyKey: cleanKey,
                    },
                    relations: {
                        soldByUser: true,
                        items: {
                            inventoryItem: { product: { category: true }, location: true },
                        },
                    },
                });

                if (existingSaleAfterConflict) {
                    if (existingSaleAfterConflict.requestHash !== requestHash) {
                        throw new ConflictException(
                            'Idempotency key has already been used with a different request payload.',
                        );
                    }
                    committedSale = existingSaleAfterConflict;
                    isReplay = true;
                } else {
                    throw err;
                }
            } else {
                throw err;
            }
        }

        // Trigger invoice generation or recover missing invoice on retry (Sale is already safely committed to DB; cannot be rolled back)
        if (this.invoicesService) {
            try {
                await this.invoicesService.generateInvoiceForSale(committedSale.id, currentUser);
            } catch (err: any) {
                this.logger.error(
                    `[INVOICE_GENERATION_FAILURE] Failed to generate or recover invoice for sale ${committedSale.saleNumber} (sale ID: ${committedSale.id}): ${err.message}`,
                    err.stack,
                );
            }
        }

        return this.sanitizeSale(committedSale, currentUser.role);
    }

    /**
     * List sales with optional filters and pagination.
     * Sanitizes confidential cost and profit data for SALES_PERSON role.
     */
    async findAll(query: QuerySaleDto, user: User) {
        const qb = this.saleRepository
            .createQueryBuilder('sale')
            .leftJoinAndSelect('sale.soldByUser', 'user')
            .leftJoinAndSelect('sale.items', 'saleItem')
            .leftJoinAndSelect('saleItem.inventoryItem', 'item')
            .leftJoinAndSelect('item.product', 'product')
            .leftJoinAndSelect('product.category', 'category')
            .leftJoinAndSelect('item.location', 'location');

        // Salesperson can only view sales they personally recorded (Business Blueprint Section 8)
        if (user.role === UserRole.SALES_PERSON) {
            qb.andWhere('user.id = :currentUserId', { currentUserId: user.id });
        }

        if (query.saleNumber) {
            const sn = `%${query.saleNumber.trim().toUpperCase()}%`;
            qb.andWhere('UPPER(sale.saleNumber) LIKE :sn', { sn });
        }

        if (query.customerPhone) {
            const phone = `%${query.customerPhone.trim()}%`;
            qb.andWhere('sale.customerPhone LIKE :phone', { phone });
        }

        if (query.startDate) {
            qb.andWhere('sale.soldAt >= :startDate', { startDate: new Date(query.startDate) });
        }

        if (query.endDate) {
            qb.andWhere('sale.soldAt <= :endDate', { endDate: new Date(query.endDate) });
        }

        qb.orderBy('sale.soldAt', 'DESC');

        const limit = query.limit || 50;
        const offset = query.offset || 0;
        qb.take(limit).skip(offset);

        const [sales, total] = await qb.getManyAndCount();

        const sanitized = sales.map(s => this.sanitizeSale(s, user.role));

        return {
            sales: sanitized,
            total,
            limit,
            offset,
        };
    }

    /**
     * Retrieve single sale by UUID or sale number.
     * Sanitizes confidential cost and profit data for SALES_PERSON role.
     * Restricts SALES_PERSON to sales they personally recorded.
     */
    async findById(identifier: string, user: User) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);

        const qb = this.saleRepository
            .createQueryBuilder('sale')
            .leftJoinAndSelect('sale.soldByUser', 'user')
            .leftJoinAndSelect('sale.items', 'saleItem')
            .leftJoinAndSelect('saleItem.inventoryItem', 'item')
            .leftJoinAndSelect('item.product', 'product')
            .leftJoinAndSelect('product.category', 'category')
            .leftJoinAndSelect('item.location', 'location');

        if (isUuid) {
            qb.where('sale.id = :id', { id: identifier });
        } else {
            qb.where('UPPER(sale.saleNumber) = :sn', { sn: identifier.trim().toUpperCase() });
        }

        const sale = await qb.getOne();

        if (!sale) {
            throw new NotFoundException(`Sale "${identifier}" not found`);
        }

        // Salesperson can only view sales they personally recorded (Business Blueprint Section 8)
        if (user.role === UserRole.SALES_PERSON && sale.soldByUser?.id !== user.id) {
            throw new ForbiddenException(
                'Access denied. Salespeople may only view sales records they personally completed.',
            );
        }

        return this.sanitizeSale(sale, user.role);
    }

    /**
     * Sanitize sales output based on caller role.
     * SALES_PERSON: purchaseCostSnapshot, grossProfitSnapshot, and profit summaries are strictly removed.
     * OWNER: purchaseCostSnapshot, grossProfitSnapshot, totalCost, and grossProfit are calculated and exposed.
     * All users: user passwordHash is strictly removed.
     */
    private sanitizeSale(sale: Sale, userRole: UserRole): any {
        const isOwner = userRole === UserRole.OWNER;
        const plainSale: any = { ...sale };

        if (plainSale.soldByUser) {
            delete plainSale.soldByUser.passwordHash;
        }

        let totalCost = 0;
        let totalGrossProfit = 0;

        if (plainSale.items && Array.isArray(plainSale.items)) {
            plainSale.items = plainSale.items.map((item: any) => {
                const itemCopy = { ...item };

                const cost = Number(itemCopy.purchaseCostSnapshot || 0);
                const profit = Number(itemCopy.grossProfitSnapshot || 0);
                totalCost += cost;
                totalGrossProfit += profit;

                if (!isOwner) {
                    delete itemCopy.purchaseCostSnapshot;
                    delete itemCopy.grossProfitSnapshot;
                }

                if (itemCopy.inventoryItem) {
                    const invCopy = { ...itemCopy.inventoryItem };
                    if (!isOwner) {
                        delete invCopy.purchaseCost;
                    }
                    itemCopy.inventoryItem = invCopy;
                }

                return itemCopy;
            });
        }

        if (isOwner) {
            plainSale.totalCost = totalCost.toFixed(2);
            plainSale.grossProfit = totalGrossProfit.toFixed(2);
        } else {
            delete plainSale.totalCost;
            delete plainSale.grossProfit;
        }

        return plainSale;
    }
}
