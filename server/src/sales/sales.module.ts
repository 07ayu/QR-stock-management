import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Sale } from './sale.entity.js';
import { SaleItem } from './sale-item.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';
import { InvoicesModule } from '../invoices/invoices.module.js';
import { SalesService } from './sales.service.js';
import { SalesController } from './sales.controller.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([Sale, SaleItem, InventoryItem]),
        InvoicesModule,
    ],
    controllers: [SalesController],
    providers: [SalesService],
    exports: [SalesService],
})
export class SalesModule {}
