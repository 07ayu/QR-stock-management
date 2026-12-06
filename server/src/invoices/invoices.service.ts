import {
    Injectable,
    NotFoundException,
    ForbiddenException,
    Logger,
    Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Invoice } from './invoice.entity.js';
import { Sale } from '../sales/sale.entity.js';
import { User } from '../users/user.entity.js';
import { QueryInvoiceDto } from './dto/query-invoice.dto.js';
import { WhatsAppDeliveryStatus, UserRole } from '../common/enums.js';
import { WHATSAPP_PROVIDER, type WhatsAppProvider } from './providers/whatsapp.provider.interface.js';

@Injectable()
export class InvoicesService {
    private readonly logger = new Logger(InvoicesService.name);
    private readonly activeDeliveries = new Set<string>();

    constructor(
        private readonly dataSource: DataSource,
        @InjectRepository(Invoice)
        private readonly invoiceRepository: Repository<Invoice>,
        @InjectRepository(Sale)
        private readonly saleRepository: Repository<Sale>,
        @Inject(WHATSAPP_PROVIDER)
        private readonly whatsAppProvider: WhatsAppProvider,
    ) {}

    /**
     * Generate an immutable invoice record for a completed sale.
     * Guaranteed idempotent: if an invoice already exists for the given sale, it is returned immediately.
     * Automatically initiates simulated WhatsApp dispatch decoupled from the sale transaction.
     */
    async generateInvoiceForSale(saleId: string, currentUser?: User) {
        // 1. Check for existing invoice (idempotent guarantee)
        const existing = await this.invoiceRepository.findOne({
            where: { sale: { id: saleId } },
            relations: {
                sale: {
                    soldByUser: true,
                    items: {
                        inventoryItem: {
                            product: {
                                category: true,
                            },
                        },
                    },
                },
            },
        });

        if (existing) {
            if (
                currentUser &&
                currentUser.role === UserRole.SALES_PERSON &&
                existing.sale?.soldByUser?.id !== currentUser.id
            ) {
                throw new ForbiddenException(
                    'Access denied. Salespeople may only access invoices for their own sales.',
                );
            }
            this.logger.log(`Invoice already exists for sale ${saleId}: ${existing.invoiceNumber}. Returning existing record.`);
            return this.sanitizeInvoice(existing, currentUser?.role);
        }

        // 2. Fetch completed sale record with full historical associations
        const sale = await this.saleRepository.findOne({
            where: { id: saleId },
            relations: {
                soldByUser: true,
                items: {
                    inventoryItem: {
                        product: {
                            category: true,
                        },
                    },
                },
            },
        });

        if (!sale) {
            throw new NotFoundException(`Sale with ID "${saleId}" not found for invoice generation.`);
        }

        if (
            currentUser &&
            currentUser.role === UserRole.SALES_PERSON &&
            sale.soldByUser?.id !== currentUser.id
        ) {
            throw new ForbiddenException(
                'Access denied. Salespeople may only generate invoices for their own sales.',
            );
        }

        // 3. Generate sequential invoice number: INV-YYMM-XXXXXX
        const [{ seq: invSeqRaw }] = await this.dataSource.query(
            "SELECT nextval('invoice_number_seq') AS seq",
        );
        const now = new Date();
        const yy = String(now.getFullYear()).slice(-2);
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const invoiceNumber = `INV-${yy}${mm}-${String(invSeqRaw).padStart(6, '0')}`;

        // 4. Construct immutable historical invoice payload (zero confidential purchase costs)
        const invoicePayload = {
            businessName: 'Main Retail Store',
            businessDetails: {
                storeCode: 'STR-01',
                facilityType: 'STORE',
                description: 'Retail Garment Sales & Invoicing',
            },
            invoiceNumber,
            saleNumber: sale.saleNumber,
            saleDate: sale.soldAt || sale.createdAt,
            customerName: sale.customerName,
            customerPhone: sale.customerPhone,
            soldBy: {
                id: sale.soldByUser?.id,
                fullName: sale.soldByUser?.fullName,
                email: sale.soldByUser?.email,
            },
            items: (sale.items || []).map(si => ({
                itemId: si.inventoryItem?.id,
                itemCode: si.inventoryItem?.itemCode,
                productName: si.inventoryItem?.product?.name || 'Garment Item',
                sku: si.inventoryItem?.product?.sku || '',
                size: si.inventoryItem?.product?.size || null,
                color: si.inventoryItem?.product?.color || null,
                category: si.inventoryItem?.product?.category?.name || 'Apparel',
                quantity: 1,
                unitPrice: si.salePrice,
                lineTotal: si.salePrice,
            })),
            itemCount: sale.items?.length || 0,
            subtotal: sale.subtotal || sale.totalAmount,
            discountType: sale.discountType || null,
            discountValue: sale.discountValue || '0.00',
            discountAmount: sale.discountAmount || '0.00',
            finalPayableAmount: sale.totalAmount,
            currency: 'INR',
            isSimulatedDemo: true,
            deliveryDisclaimer: 'DEMO MODE: Simulated WhatsApp Dispatch. No real messages are sent.',
        };

        // 5. Persist Invoice record
        const invoice = this.invoiceRepository.create({
            invoiceNumber,
            sale,
            whatsappStatus: WhatsAppDeliveryStatus.NOT_SENT,
            invoicePayload,
        });

        let savedInvoice: Invoice;
        try {
            savedInvoice = await this.invoiceRepository.save(invoice);
            this.logger.log(`Created Invoice ${savedInvoice.invoiceNumber} for Sale ${sale.saleNumber}.`);
        } catch (err: any) {
            // Handle Postgres unique constraint violation (23505) specifically on sale_id
            const isSaleIdConflict =
                err?.code === '23505' &&
                (err.constraint === 'REL_d8a00152c976a4c6a391b1eb49' ||
                    err.constraint === 'IDX_d8a00152c976a4c6a391b1eb49' ||
                    err.driverError?.constraint === 'REL_d8a00152c976a4c6a391b1eb49' ||
                    err.driverError?.constraint === 'IDX_d8a00152c976a4c6a391b1eb49' ||
                    (typeof err.detail === 'string' && (err.detail.includes('(sale_id)') || err.detail.includes('sale_id'))));

            if (isSaleIdConflict) {
                const existingConcurrent = await this.invoiceRepository.findOne({
                    where: { sale: { id: saleId } },
                    relations: {
                        sale: {
                            soldByUser: true,
                            items: {
                                inventoryItem: {
                                    product: { category: true },
                                },
                            },
                        },
                    },
                });
                if (existingConcurrent) {
                    this.logger.log(
                        `Concurrent invoice creation resolved for sale ${saleId}: ${existingConcurrent.invoiceNumber}. Returning existing record.`,
                    );
                    return this.sanitizeInvoice(existingConcurrent, currentUser?.role);
                }
            }
            // Rethrow any unrelated 23505 (e.g. invoice_number collision) or other error
            throw err;
        }

        // 6. Asynchronously trigger simulated WhatsApp dispatch decoupled from current transaction
        setImmediate(async () => {
            try {
                if (this.dataSource.isInitialized) {
                    await this.dispatchDelivery(savedInvoice.id);
                }
            } catch (err: any) {
                if (this.dataSource.isInitialized) {
                    this.logger.error(
                        `Background dispatch error for Invoice ${savedInvoice.id} (${savedInvoice.invoiceNumber}): ${err.message}`,
                        err.stack,
                    );
                    try {
                        await this.invoiceRepository.update(savedInvoice.id, {
                            whatsappStatus: WhatsAppDeliveryStatus.FAILED,
                            errorMessage: `Dispatch error: ${err.message}`,
                            lastAttemptAt: new Date(),
                        });
                    } catch (updateErr: any) {
                        this.logger.error(
                            `Failed to record dispatch failure on invoice ${savedInvoice.id}: ${updateErr.message}`,
                        );
                    }
                }
            }
        });

        return this.sanitizeInvoice(savedInvoice, currentUser?.role);
    }

    /**
     * Dispatch WhatsApp message delivery via provider (DEMO MODE).
     * Guarded against concurrent duplicate dispatch.
     */
    async dispatchDelivery(invoiceId: string): Promise<Invoice> {
        // Prevent concurrent duplicate executions on the same invoice
        if (this.activeDeliveries.has(invoiceId)) {
            this.logger.warn(`Delivery attempt already in progress for invoice ${invoiceId}. Skipping duplicate request.`);
            const current = await this.invoiceRepository.findOne({ where: { id: invoiceId } });
            return current!;
        }

        this.activeDeliveries.add(invoiceId);

        try {
            const invoice = await this.invoiceRepository.findOne({
                where: { id: invoiceId },
                relations: { sale: true },
            });

            if (!invoice) {
                throw new NotFoundException(`Invoice with ID "${invoiceId}" not found for dispatch.`);
            }

            const attemptTimestamp = new Date();
            invoice.lastAttemptAt = attemptTimestamp;

            // Execute provider delivery (Simulated in MockWhatsAppProvider)
            const result = await this.whatsAppProvider.sendInvoice(invoice, invoice.sale.customerPhone);

            if (result.success) {
                invoice.whatsappStatus = result.status; // Marked SENT (simulated acceptance)
                invoice.whatsappMessageId = result.messageId || null;
                invoice.sentAt = result.timestamp;
                invoice.errorMessage = null;
            } else {
                invoice.whatsappStatus = WhatsAppDeliveryStatus.FAILED;
                invoice.errorMessage = result.errorMessage || 'Simulated delivery failed.';
            }

            return await this.invoiceRepository.save(invoice);
        } finally {
            this.activeDeliveries.delete(invoiceId);
        }
    }

    /**
     * Retry failed WhatsApp delivery.
     * Authorized for OWNER or the SALES_PERSON who completed the sale.
     */
    async retryDelivery(invoiceId: string, currentUser: User): Promise<Invoice> {
        const invoice = await this.invoiceRepository.findOne({
            where: { id: invoiceId },
            relations: { sale: { soldByUser: true } },
        });

        if (!invoice) {
            throw new NotFoundException(`Invoice with ID "${invoiceId}" not found.`);
        }

        // Authorization check: Salesperson can only retry their own invoices
        if (
            currentUser.role === UserRole.SALES_PERSON &&
            invoice.sale?.soldByUser?.id !== currentUser.id
        ) {
            throw new ForbiddenException(
                'Access denied. Salespeople may only retry invoice deliveries for sales they personally recorded.',
            );
        }

        const updated = await this.dispatchDelivery(invoice.id);
        return this.sanitizeInvoice(updated, currentUser.role);
    }

    /**
     * Explicitly simulate delivery confirmation (SENT -> DELIVERED).
     * Used for interactive demo verification of the DELIVERED status transition.
     */
    async simulateDeliveredConfirmation(invoiceId: string, currentUser: User): Promise<Invoice> {
        const invoice = await this.invoiceRepository.findOne({
            where: { id: invoiceId },
            relations: { sale: { soldByUser: true } },
        });

        if (!invoice) {
            throw new NotFoundException(`Invoice with ID "${invoiceId}" not found.`);
        }

        if (
            currentUser.role === UserRole.SALES_PERSON &&
            invoice.sale?.soldByUser?.id !== currentUser.id
        ) {
            throw new ForbiddenException('Access denied. Unauthorized invoice access.');
        }

        invoice.whatsappStatus = WhatsAppDeliveryStatus.DELIVERED;
        const saved = await this.invoiceRepository.save(invoice);
        return this.sanitizeInvoice(saved, currentUser.role);
    }

    /**
     * List invoices with filtering, pagination, and role-based authorization.
     */
    async findAll(query: QueryInvoiceDto, user: User) {
        const qb = this.invoiceRepository
            .createQueryBuilder('invoice')
            .leftJoinAndSelect('invoice.sale', 'sale')
            .leftJoinAndSelect('sale.soldByUser', 'soldByUser');

        // Salesperson can only view invoices for their own sales
        if (user.role === UserRole.SALES_PERSON) {
            qb.andWhere('soldByUser.id = :currentUserId', { currentUserId: user.id });
        }

        if (query.invoiceNumber) {
            const num = `%${query.invoiceNumber.trim().toUpperCase()}%`;
            qb.andWhere('UPPER(invoice.invoiceNumber) LIKE :num', { num });
        }

        if (query.customerPhone) {
            const phone = `%${query.customerPhone.trim()}%`;
            qb.andWhere('sale.customerPhone LIKE :phone', { phone });
        }

        if (query.whatsappStatus) {
            qb.andWhere('invoice.whatsappStatus = :wStatus', { wStatus: query.whatsappStatus });
        }

        if (query.startDate) {
            qb.andWhere('invoice.createdAt >= :startDate', { startDate: new Date(query.startDate) });
        }

        if (query.endDate) {
            qb.andWhere('invoice.createdAt <= :endDate', { endDate: new Date(query.endDate) });
        }

        qb.orderBy('invoice.createdAt', 'DESC');

        const limit = query.limit || 50;
        const offset = query.offset || 0;
        qb.take(limit).skip(offset);

        const [invoices, total] = await qb.getManyAndCount();

        const sanitized = invoices.map(inv => this.sanitizeInvoice(inv, user.role));

        return {
            invoices: sanitized,
            total,
            limit,
            offset,
        };
    }

    /**
     * Retrieve single invoice by UUID or invoice number.
     * Enforces that salespeople can only access invoices for their own sales.
     */
    async findById(identifier: string, user: User) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);

        const qb = this.invoiceRepository
            .createQueryBuilder('invoice')
            .leftJoinAndSelect('invoice.sale', 'sale')
            .leftJoinAndSelect('sale.soldByUser', 'soldByUser')
            .leftJoinAndSelect('sale.items', 'saleItem')
            .leftJoinAndSelect('saleItem.inventoryItem', 'item')
            .leftJoinAndSelect('item.product', 'product');

        if (isUuid) {
            qb.where('invoice.id = :id', { id: identifier });
        } else {
            qb.where('UPPER(invoice.invoiceNumber) = :num', { num: identifier.trim().toUpperCase() });
        }

        const invoice = await qb.getOne();

        if (!invoice) {
            throw new NotFoundException(`Invoice "${identifier}" not found`);
        }

        // Authorization check: Salesperson can only view their own invoices
        if (user.role === UserRole.SALES_PERSON && invoice.sale?.soldByUser?.id !== user.id) {
            throw new ForbiddenException(
                'Access denied. Salespeople may only view invoices for sales they personally recorded.',
            );
        }

        return this.sanitizeInvoice(invoice, user.role);
    }

    /**
     * Retrieve invoice associated with a sale.
     */
    async findBySaleId(saleId: string, user: User) {
        const qb = this.invoiceRepository
            .createQueryBuilder('invoice')
            .leftJoinAndSelect('invoice.sale', 'sale')
            .leftJoinAndSelect('sale.soldByUser', 'soldByUser')
            .leftJoinAndSelect('sale.items', 'saleItem')
            .leftJoinAndSelect('saleItem.inventoryItem', 'item')
            .leftJoinAndSelect('item.product', 'product')
            .where('sale.id = :saleId', { saleId });

        const invoice = await qb.getOne();

        if (!invoice) {
            throw new NotFoundException(`Invoice for sale "${saleId}" not found`);
        }

        if (user.role === UserRole.SALES_PERSON && invoice.sale?.soldByUser?.id !== user.id) {
            throw new ForbiddenException(
                'Access denied. Salespeople may only view invoices for sales they personally recorded.',
            );
        }

        return this.sanitizeInvoice(invoice, user.role);
    }

    /**
     * Sanitize invoice and attached sale records.
     * Strictly removes password hashes, purchase costs and gross profit for SALES_PERSON.
     */
    private sanitizeInvoice(invoice: Invoice, userRole?: UserRole): any {
        const plain: any = { ...invoice };

        if (plain.sale) {
            const saleCopy: any = { ...plain.sale };

            if (saleCopy.soldByUser) {
                delete saleCopy.soldByUser.passwordHash;
            }

            if (userRole === UserRole.SALES_PERSON) {
                delete saleCopy.totalCost;
                delete saleCopy.grossProfit;

                if (saleCopy.items && Array.isArray(saleCopy.items)) {
                    saleCopy.items = saleCopy.items.map((it: any) => {
                        const itCopy = { ...it };
                        delete itCopy.purchaseCostSnapshot;
                        delete itCopy.grossProfitSnapshot;
                        if (itCopy.inventoryItem) {
                            const invCopy = { ...itCopy.inventoryItem };
                            delete invCopy.purchaseCost;
                            itCopy.inventoryItem = invCopy;
                        }
                        return itCopy;
                    });
                }
            }

            plain.sale = saleCopy;
        }

        return plain;
    }
}
