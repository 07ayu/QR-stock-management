import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Location } from './location.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';
import { ReceivingRecord } from '../inventory/receiving-record.entity.js';
import { LocationsService } from './locations.service.js';
import { LocationsController } from './locations.controller.js';

@Module({
    imports: [TypeOrmModule.forFeature([Location, InventoryItem, ReceivingRecord])],
    controllers: [LocationsController],
    providers: [LocationsService],
    exports: [LocationsService, TypeOrmModule],
})
export class LocationsModule {}
