import { describe, it, expect, beforeEach, vi } from 'vitest';
import { InvoicesService } from './invoices.service.js';
import { MockWhatsAppProvider } from './providers/mock-whatsapp.provider.js';
import { WhatsAppDeliveryStatus, UserRole } from '../common/enums.js';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { User } from '../users/user.entity.js';

describe('InvoicesService & MockWhatsAppProvider', () => {
    let service: InvoicesService;
    let mockWhatsAppProvider: MockWhatsAppProvider;
    let mockInvoiceRepo: any;
    let mockSaleRepo: any;
    let mockDataSource: any;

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

    const mockSalesPerson1: User = {
        id: 'sales-uuid-1',
        email: 'sales1@store.com',
        fullName: 'Sales Associate One',
        passwordHash: 'secret-hash-1',
        role: UserRole.SALES_PERSON,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    const mockSalesPerson2: User = {
        id: 'sales-uuid-2',
        email: 'sales2@store.com',
        fullName: 'Sales Associate Two',
        passwordHash: 'secret-hash-2',
        role: UserRole.SALES_PERSON,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    const mockSale = {
        id: 'sale-uuid-1',
        saleNumber: 'SALE-2611-000001',
        customerName: 'Kavita Roy',
        customerPhone: '+91 98765 43210',
        totalAmount: '1499.00',
        soldAt: new Date(),
        createdAt: new Date(),
        soldByUser: mockSalesPerson1,
        items: [
            {
                id: 'si-1',
                salePrice: '1499.00',
                purchaseCostSnapshot: '500.00',
                grossProfitSnapshot: '999.00',
                inventoryItem: {
                    id: 'item-1',
                    itemCode: 'ITM-2611-0000001',
                    purchaseCost: '500.00',
                    product: {
                        name: 'Silk Kurti',
                        sku: 'KURTI-M-RED',
                        size: 'M',
                        color: 'Red',
                        category: { name: 'Ethnic Wear' },
                    },
                },
            },
        ],
    };

    beforeEach(() => {
        mockWhatsAppProvider = new MockWhatsAppProvider();

        mockInvoiceRepo = {
            findOne: vi.fn(),
            find: vi.fn(),
            save: vi.fn(inv => Promise.resolve({ id: inv.id || 'inv-uuid-1', ...inv })),
            create: vi.fn(data => ({ id: 'inv-uuid-1', ...data })),
            createQueryBuilder: vi.fn(),
        };

        mockSaleRepo = {
            findOne: vi.fn().mockResolvedValue(mockSale),
        };

        mockDataSource = {
            query: vi.fn().mockResolvedValue([{ seq: 77 }]),
        };

        service = new InvoicesService(
            mockDataSource,
            mockInvoiceRepo,
            mockSaleRepo,
            mockWhatsAppProvider,
        );
    });

    describe('MockWhatsAppProvider (DEMO MODE)', () => {
        it('should simulate acceptance and assign status SENT, NOT DELIVERED', async () => {
            const fakeInvoice: any = {
                id: 'inv-1',
                invoiceNumber: 'INV-2611-000077',
            };

            const result = await mockWhatsAppProvider.sendInvoice(fakeInvoice, '+91 98765 43210');
            expect(result.success).toBe(true);
            expect(result.status).toBe(WhatsAppDeliveryStatus.SENT);
            expect(result.messageId).toMatch(/^MOCK-WA-\d+-[A-Z0-9]+$/);
            expect(result.simulated).toBe(true);
        });

        it('should simulate failure when phone number is invalid or has failure trigger', async () => {
            const fakeInvoice: any = {
                id: 'inv-1',
                invoiceNumber: 'INV-2611-000077',
            };

            const result = await mockWhatsAppProvider.sendInvoice(fakeInvoice, '+91 000 (FAIL_DELIVERY)');
            expect(result.success).toBe(false);
            expect(result.status).toBe(WhatsAppDeliveryStatus.FAILED);
            expect(result.errorMessage).toContain('Simulated WhatsApp failure');
        });
    });

    describe('InvoicesService', () => {
        it('should generate an invoice for a sale with immutable payload and sequential number', async () => {
            mockInvoiceRepo.findOne.mockResolvedValueOnce(null); // No existing invoice

            const invoice = await service.generateInvoiceForSale(mockSale.id, mockOwnerUser);

            expect(invoice.invoiceNumber).toMatch(/^INV-\d{4}-\d{6}$/);
            expect(invoice.invoicePayload).toBeDefined();
            expect(invoice.invoicePayload.saleNumber).toBe(mockSale.saleNumber);
            expect(invoice.invoicePayload.customerName).toBe(mockSale.customerName);
            expect(invoice.invoicePayload.items.length).toBe(1);
            expect(invoice.invoicePayload.items[0].productName).toBe('Silk Kurti');
            expect(invoice.invoicePayload.finalPayableAmount).toBe('1499.00');
            expect(invoice.invoicePayload.isSimulatedDemo).toBe(true);
        });

        it('should be idempotent: return existing invoice if already generated for the sale', async () => {
            const existingInvoice = {
                id: 'existing-inv-1',
                invoiceNumber: 'INV-2611-000010',
                sale: mockSale,
                whatsappStatus: WhatsAppDeliveryStatus.SENT,
                invoicePayload: { customerName: 'Kavita Roy' },
            };
            mockInvoiceRepo.findOne.mockResolvedValueOnce(existingInvoice);

            const result = await service.generateInvoiceForSale(mockSale.id, mockOwnerUser);
            expect(result.id).toBe('existing-inv-1');
            expect(result.invoiceNumber).toBe('INV-2611-000010');
            // Query for next sequence value should NOT be called
            expect(mockDataSource.query).not.toHaveBeenCalled();
        });

        it('should sanitize sensitive cost and profit fields for SALES_PERSON', async () => {
            mockInvoiceRepo.findOne.mockResolvedValueOnce(null);

            const invoice = await service.generateInvoiceForSale(mockSale.id, mockSalesPerson1);

            // Payload must NOT contain purchase cost or gross profit
            expect(invoice.invoicePayload.items[0].purchaseCost).toBeUndefined();
            expect(invoice.invoicePayload.items[0].purchaseCostSnapshot).toBeUndefined();
            expect(invoice.invoicePayload.items[0].grossProfitSnapshot).toBeUndefined();
            expect(invoice.sale.totalCost).toBeUndefined();
            expect(invoice.sale.grossProfit).toBeUndefined();
            expect(invoice.sale.items[0].purchaseCostSnapshot).toBeUndefined();
        });

        it('should block SALES_PERSON from accessing another staff members invoice (403 Forbidden)', async () => {
            const saleBySalesperson1 = {
                ...mockSale,
                soldByUser: mockSalesPerson1,
            };

            const mockQb = {
                leftJoinAndSelect: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue({
                    id: 'inv-uuid-1',
                    invoiceNumber: 'INV-2611-000001',
                    sale: saleBySalesperson1,
                }),
            };
            mockInvoiceRepo.createQueryBuilder.mockReturnValue(mockQb);

            // Salesperson 2 attempts to view Salesperson 1's invoice
            await expect(
                service.findById('inv-uuid-1', mockSalesPerson2),
            ).rejects.toThrow(ForbiddenException);
        });

        it('should allow OWNER to access any invoice', async () => {
            const mockQb = {
                leftJoinAndSelect: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                getOne: vi.fn().mockResolvedValue({
                    id: 'inv-uuid-1',
                    invoiceNumber: 'INV-2611-000001',
                    sale: mockSale,
                }),
            };
            mockInvoiceRepo.createQueryBuilder.mockReturnValue(mockQb);

            const result = await service.findById('inv-uuid-1', mockOwnerUser);
            expect(result.id).toBe('inv-uuid-1');
        });

        it('should prevent concurrent duplicate delivery dispatches via in-memory lock', async () => {
            const invoice = {
                id: 'inv-uuid-concurrent',
                invoiceNumber: 'INV-2611-000088',
                sale: mockSale,
                whatsappStatus: WhatsAppDeliveryStatus.NOT_SENT,
            };
            mockInvoiceRepo.findOne.mockResolvedValue(invoice);

            // Spy on provider sendInvoice
            const sendSpy = vi.spyOn(mockWhatsAppProvider, 'sendInvoice');

            // Intentionally inject the lock to simulate an ongoing dispatch in progress
            (service as any).activeDeliveries.add('inv-uuid-concurrent');

            const res = await service.dispatchDelivery('inv-uuid-concurrent');

            // Provider should NOT have been called due to in-memory lock
            expect(sendSpy).not.toHaveBeenCalled();
            expect(res.id).toBe('inv-uuid-concurrent');

            // Clean up lock
            (service as any).activeDeliveries.delete('inv-uuid-concurrent');
        });

        it('should handle repeated simulated delivery confirmations idempotently', async () => {
            const invoice = {
                id: 'inv-uuid-delivered',
                invoiceNumber: 'INV-2611-000099',
                sale: mockSale,
                whatsappStatus: WhatsAppDeliveryStatus.SENT,
            };
            mockInvoiceRepo.findOne.mockResolvedValue(invoice);

            // First simulation
            const first = await service.simulateDeliveredConfirmation('inv-uuid-delivered', mockOwnerUser);
            expect(first.whatsappStatus).toBe(WhatsAppDeliveryStatus.DELIVERED);

            // Repeated simulation
            const second = await service.simulateDeliveredConfirmation('inv-uuid-delivered', mockOwnerUser);
            expect(second.whatsappStatus).toBe(WhatsAppDeliveryStatus.DELIVERED);
            expect(mockInvoiceRepo.save).toHaveBeenCalledTimes(2);
        });

        it('should demonstrate process restart clears in-memory activeDeliveries lock', () => {
            // Fresh instance represents process restart in fork mode
            const freshInstance = new InvoicesService(
                mockDataSource,
                mockInvoiceRepo,
                mockSaleRepo,
                mockWhatsAppProvider,
            );

            expect((freshInstance as any).activeDeliveries.size).toBe(0);
        });

        it('should resolve concurrent 23505 constraint violation on sale_id and return existing invoice', async () => {
            // First findOne returns null (no existing invoice prior to attempt)
            mockInvoiceRepo.findOne
                .mockResolvedValueOnce(null) // Step 1 check
                .mockResolvedValueOnce({     // Concurrent recovery check
                    id: 'inv-concurrent-id',
                    invoiceNumber: 'INV-2611-000077',
                    sale: mockSale,
                });

            // Simulate race condition: another concurrent process committed the invoice first
            const saleIdConflictErr: any = new Error('duplicate key value violates unique constraint');
            saleIdConflictErr.code = '23505';
            saleIdConflictErr.constraint = 'REL_d8a00152c976a4c6a391b1eb49';
            mockInvoiceRepo.save.mockRejectedValueOnce(saleIdConflictErr);

            const result = await service.generateInvoiceForSale('sale-uuid-1', mockOwnerUser);
            expect(result).toBeDefined();
            expect(result.id).toBe('inv-concurrent-id');
            expect(result.invoiceNumber).toBe('INV-2611-000077');
        });

        it('should rethrow unrelated 23505 unique constraint violations (e.g. duplicate invoice_number)', async () => {
            mockInvoiceRepo.findOne.mockResolvedValueOnce(null);

            const unrelatedConflictErr: any = new Error('duplicate key value violates unique constraint');
            unrelatedConflictErr.code = '23505';
            unrelatedConflictErr.constraint = 'IDX_d8f8d3788694e1b3f96c42c36f'; // invoice_number index
            mockInvoiceRepo.save.mockRejectedValueOnce(unrelatedConflictErr);

            await expect(
                service.generateInvoiceForSale('sale-uuid-1', mockOwnerUser),
            ).rejects.toThrow('duplicate key value violates unique constraint');
        });
    });
});
