import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsService } from './analytics.service.js';
import { Sale } from '../sales/sale.entity.js';
import { SaleItem } from '../sales/sale-item.entity.js';
import { User } from '../users/user.entity.js';

@Module({
    imports: [
        TypeOrmModule.forFeature([Sale, SaleItem, User]),
    ],
    controllers: [AnalyticsController],
    providers: [AnalyticsService],
    exports: [AnalyticsService],
})
export class AnalyticsModule {}
