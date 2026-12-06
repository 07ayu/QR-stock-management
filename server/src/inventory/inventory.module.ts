import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryItem } from './inventory-item.entity.js';
import { ReceivingRecord } from './receiving-record.entity.js';
import { StockTransfer } from './stock-transfer.entity.js';
import { Product } from '../products/product.entity.js';
import { Location } from '../locations/location.entity.js';
import { User } from '../users/user.entity.js';
import { InventoryService } from './inventory.service.js';
import { InventoryController } from './inventory.controller.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            InventoryItem,
            ReceivingRecord,
            StockTransfer,
            Product,
            Location,
            User,
        ]),
    ],
    controllers: [InventoryController],
    providers: [InventoryService],
    exports: [InventoryService, TypeOrmModule],
})
export class InventoryModule {}
