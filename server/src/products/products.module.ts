import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from './product.entity.js';
import { Category } from '../categories/category.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';
import { ReceivingRecord } from '../inventory/receiving-record.entity.js';
import { ProductsService } from './products.service.js';
import { ProductsController } from './products.controller.js';

@Module({
    imports: [TypeOrmModule.forFeature([Product, Category, InventoryItem, ReceivingRecord])],
    controllers: [ProductsController],
    providers: [ProductsService],
    exports: [ProductsService, TypeOrmModule],
})
export class ProductsModule {}
